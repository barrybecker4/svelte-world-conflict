import type { MapUpdate } from '../../bookkeeping/schema';
import type { GameRecord } from '../../types';
import { requireLevelConstraints, roomsOnShortestPath } from '../constraints/levelConstraints';
import {
    addRoomsToRevealState,
    allKnownRoomIds,
    getActiveLevelState,
    isBlueprintMode,
    persistBlueprintDoorStates,
    projectActiveBlueprintMap,
    updateEntityStateInActiveLevel
} from '../levelState';
import { prepareExplorationMapForRender } from '../../map/explorationMap';
import { revealSecretDoorsForDoorStates } from '../../turn/doors/applyDoorStatesFromBeatPlan';
import {
    applyBlueprintDoorAndPresence,
    applyBlueprintMapMoves,
    applyBlueprintPositionUpdates,
    applyLevelTransitionIfNeeded,
    collectRoomsToReveal,
    filterMovesForTransitionLevel,
    getActiveLevelContext,
    inferTransitionFromMoves,
    parseMemberSlots
} from './applyBlueprintMapUpdatePhases';
import { syncRevealStateFromExplorationMap } from './levelReveal';

export function hasBlueprintMapUpdateContent(update: MapUpdate | undefined): boolean {
    if (!update) return false;
    return Boolean(
        update.reveal?.length ||
            update.move?.length ||
            update.doorStates?.length ||
            update.present?.length ||
            update.clearPresent?.length ||
            update.landmarks?.length ||
            update.entityStates?.length ||
            update.levelTransition
    );
}

export function hasBlueprintNonMovementMapContent(update: MapUpdate | undefined): boolean {
    if (!update) return false;
    return Boolean(
        update.doorStates?.length ||
            update.present?.length ||
            update.clearPresent?.length ||
            update.landmarks?.length ||
            update.entityStates?.length
    );
}

export function applyBlueprintMapUpdate(
    game: GameRecord,
    update: MapUpdate,
    witnessingSlots: string[]
): void {
    const memberSlots = parseMemberSlots(witnessingSlots);
    const scenario = {
        id: game.dnd.scenarioId,
        useBlueprintLevels: true
    } as import('../../types').Scenario;

    const previousPositions = { ...(game.dnd.explorationMap?.positions ?? {}) };
    const { levelState, activeLevelId: activeLevelIdBefore } = getActiveLevelContext(game);
    const constraints = levelState ? requireLevelConstraints(scenario.id) : undefined;

    let transition = update.levelTransition ?? (
        constraints && activeLevelIdBefore
            ? inferTransitionFromMoves(update.move, constraints, activeLevelIdBefore)
            : undefined
    );
    let moves = update.move;

    applyLevelTransitionIfNeeded(game, scenario, transition, memberSlots);
    if (transition?.toLevelId && constraints) {
        moves = filterMovesForTransitionLevel(moves, constraints, transition);
    }

    const { levelState: activeAfterTransition } = getActiveLevelContext(game);
    const activeLevelId = game.dnd.campaignLevels?.activeLevelId;
    if (activeAfterTransition && constraints && activeLevelId) {
        const roomsToReveal = collectRoomsToReveal(
            update,
            moves,
            constraints,
            activeLevelId,
            game,
            previousPositions
        );
        if (roomsToReveal.length > 0) {
            addRoomsToRevealState(activeAfterTransition, roomsToReveal, witnessingSlots);
        }
        applyBlueprintPositionUpdates(game, moves, memberSlots);
    }

    applyBlueprintMapMoves(game, moves, memberSlots);

    if (game.dnd.explorationMap) {
        applyBlueprintDoorAndPresence(game, update, memberSlots);
        persistBlueprintDoorStates(game, update.doorStates);
        revealSecretDoorsForDoorStates(game, update.doorStates);
    }

    for (const entry of update.entityStates ?? []) {
        updateEntityStateInActiveLevel(game, entry.entityId.trim(), entry.state);
    }

    syncRevealStateFromExplorationMap(game);
    if (game.dnd.explorationMap) {
        prepareExplorationMapForRender(game.dnd.explorationMap);
    }
}

export function inferBlueprintRevealFromMove(
    game: GameRecord,
    locationId: string,
    previousId: string | undefined,
    witnessingSlots: string[]
): void {
    if (!isBlueprintMode(game)) return;
    const levelState = getActiveLevelState(game);
    if (!levelState) return;
    const constraints = requireLevelConstraints(game.dnd.scenarioId);
    const levelId = game.dnd.campaignLevels!.activeLevelId;
    const rooms = [locationId];
    if (previousId) {
        rooms.push(...roomsOnShortestPath(constraints, levelId, previousId, locationId));
    }
    addRoomsToRevealState(levelState, [...new Set(rooms)], witnessingSlots);
    projectActiveBlueprintMap(game, parseMemberSlots(witnessingSlots));
}

export function rejectUnknownDiscoverInBlueprintMode(
    game: GameRecord,
    update: MapUpdate | undefined
): MapUpdate | undefined {
    if (!update || !isBlueprintMode(game)) return update;
    const known = allKnownRoomIds(game);
    const discover = (update.discover ?? []).filter((d) => known.has(d.id.trim()));
    const revealFromDiscover = (update.discover ?? [])
        .filter((d) => known.has(d.id.trim()))
        .map((d) => ({ roomId: d.id.trim() }));
    return {
        ...update,
        discover: discover.length > 0 ? discover : undefined,
        reveal: [...(update.reveal ?? []), ...revealFromDiscover]
    };
}
