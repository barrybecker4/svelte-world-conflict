import type { MapUpdate } from '../bookkeeping/bookkeeping';
import type { GameRecord } from '../types';
import { requireLevelConstraints, roomLevelId, roomsOnShortestPath } from './levelConstraints';
import {
    addRoomsToRevealState,
    allKnownRoomIds,
    applyBlueprintLevelTransition,
    findBlueprintLevelTransition,
    getActiveLevelState,
    hasBlueprintAscendIntent,
    hasBlueprintDescendIntent,
    hasBlueprintTownIntent,
    isBlueprintMode,
    persistBlueprintDoorStates,
    projectActiveBlueprintMap,
    updateEntityStateInActiveLevel
} from './levelState';
import { applyMapUpdate, prepareExplorationMapForRender } from '../map/explorationMap';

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

/** Blueprint map fields the bookkeeping LLM may still update (not position). */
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
    witnessingSlots: string[],
    sceneText?: string
): void {
    const memberSlots = witnessingSlots
        .map((s) => parseInt(s, 10))
        .filter((n) => !Number.isNaN(n));
    const scenario = {
        id: game.dnd.scenarioId,
        useBlueprintLevels: true
    } as import('../types').Scenario;

    const previousPositions = { ...(game.dnd.explorationMap?.positions ?? {}) };
    const levelState = getActiveLevelState(game);
    const constraints = levelState ? requireLevelConstraints(scenario.id) : undefined;

    let transition = update.levelTransition;
    let moves = update.move;
    const activeLevelIdBefore = game.dnd.campaignLevels?.activeLevelId;
    if (
        !transition?.toLevelId &&
        constraints &&
        activeLevelIdBefore &&
        moves?.length
    ) {
        for (const move of moves) {
            const toRoomId = move.locationId.trim();
            const toLevelId = roomLevelId(constraints, toRoomId);
            if (!toLevelId || toLevelId === activeLevelIdBefore) continue;
            const match = constraints.levelTransitions.find(
                (t) => t.toLevelId === toLevelId && t.toRoomId === toRoomId
            );
            if (match) {
                transition = {
                    fromRoomId: match.fromRoomId,
                    toLevelId: match.toLevelId,
                    toRoomId: match.toRoomId
                };
                break;
            }
        }
    }
    if (transition?.toLevelId && transition.toRoomId) {
        applyBlueprintLevelTransition(
            game,
            scenario,
            {
                fromRoomId: transition.fromRoomId,
                toLevelId: transition.toLevelId,
                toRoomId: transition.toRoomId
            },
            memberSlots
        );
        if (moves?.length && constraints) {
            moves = moves.filter(
                (m) => roomLevelId(constraints, m.locationId.trim()) === transition.toLevelId
            );
        }
    } else if (transition?.fromRoomId) {
        const levels = game.dnd.campaignLevels!;
        const match = findBlueprintLevelTransition(
            constraints!,
            levels.activeLevelId,
            transition.fromRoomId,
            sceneText ?? ''
        );
        if (match) {
            applyBlueprintLevelTransition(game, scenario, match, memberSlots);
        }
    }

    const activeAfterTransition = getActiveLevelState(game);
    const activeLevelId = game.dnd.campaignLevels?.activeLevelId;
    if (activeAfterTransition && constraints && activeLevelId) {
        const roomsToReveal = new Set<string>();
        for (const reveal of update.reveal ?? []) {
            const roomId = reveal.roomId.trim();
            if (!roomId || !allKnownRoomIds(game).has(roomId)) continue;
            if (roomLevelId(constraints, roomId) === activeLevelId) {
                roomsToReveal.add(roomId);
            }
        }
        for (const move of moves ?? []) {
            const toRoomId = move.locationId.trim();
            if (!toRoomId || !allKnownRoomIds(game).has(toRoomId)) continue;
            const toLevelId = roomLevelId(constraints, toRoomId);
            if (toLevelId !== activeLevelId) continue;
            roomsToReveal.add(toRoomId);
            const fromRoomId = previousPositions[move.slot];
            if (!fromRoomId) continue;
            const fromLevelId = roomLevelId(constraints, fromRoomId);
            if (fromLevelId === activeLevelId) {
                for (const roomId of roomsOnShortestPath(
                    constraints,
                    activeLevelId,
                    fromRoomId,
                    toRoomId
                )) {
                    roomsToReveal.add(roomId);
                }
            }
        }
        if (roomsToReveal.size > 0) {
            addRoomsToRevealState(activeAfterTransition, [...roomsToReveal], witnessingSlots);
        }

        const nextPositions: Record<string, string> = {};
        for (const [slot, roomId] of Object.entries(game.dnd.explorationMap?.positions ?? {})) {
            if (roomId && game.dnd.explorationMap?.locations[roomId]) {
                nextPositions[slot] = roomId;
            }
        }
        for (const move of moves ?? []) {
            const toRoomId = move.locationId.trim();
            if (toRoomId && game.dnd.explorationMap?.locations[toRoomId]) {
                nextPositions[move.slot] = toRoomId;
            }
        }
        projectActiveBlueprintMap(game, memberSlots, nextPositions);
    }

    if (game.dnd.explorationMap && moves?.length) {
        const validMoves = moves.filter((m) =>
            Boolean(game.dnd.explorationMap!.locations[m.locationId.trim()])
        );
        if (validMoves.length > 0) {
            applyMapUpdate(
                game.dnd.explorationMap,
                { move: validMoves },
                memberSlots,
                sceneText
            );
        }
    }

    if (game.dnd.explorationMap) {
        const doorAndPresence: MapUpdate = {
            doorStates: update.doorStates,
            present: update.present,
            clearPresent: update.clearPresent,
            landmarks: update.landmarks
        };
        applyMapUpdate(game.dnd.explorationMap, doorAndPresence, witnessingSlots, sceneText);
        persistBlueprintDoorStates(game, update.doorStates);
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
    const memberSlots = witnessingSlots.map((s) => parseInt(s, 10)).filter((n) => !Number.isNaN(n));
    projectActiveBlueprintMap(game, memberSlots);
}

function syncRevealStateFromExplorationMap(game: GameRecord): void {
    const levels = game.dnd.campaignLevels;
    const map = game.dnd.explorationMap;
    if (!levels || !map?.blueprintLevelId) return;
    const state = levels.levelsById[levels.activeLevelId];
    if (!state) return;

    for (const [slot, roomIds] of Object.entries(map.exploredBySlot)) {
        state.revealState.revealedBySlot[slot] = roomIds.filter((id) => Boolean(map.locations[id]));
    }
    const union = new Set<string>();
    for (const ids of Object.values(state.revealState.revealedBySlot)) {
        for (const id of ids) {
            union.add(id);
        }
    }
    state.revealState.revealedRoomIds = [...union];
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
