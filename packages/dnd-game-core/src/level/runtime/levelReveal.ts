import type { CampaignLevelState, EntityRuntimeState } from '../types';
import type { GameRecord, Scenario } from '../../types';
import { levelDefinitionFor, requireLevelConstraints } from '../constraints/levelConstraints';
import { projectLevelToExplorationMap, syncExploredFromReveal } from '../blueprintToMap';
import { getActiveLevelState, scenarioUsesBlueprintLevels } from '../generation/levelGeneration';

export function addRoomsToRevealState(
    levelState: CampaignLevelState,
    roomIds: string[],
    witnessingSlots: Array<string | number>
): boolean {
    let changed = false;
    for (const roomId of roomIds) {
        if (!levelState.blueprint.rooms.some((r) => r.id === roomId)) continue;
        if (!levelState.revealState.revealedRoomIds.includes(roomId)) {
            levelState.revealState.revealedRoomIds.push(roomId);
            changed = true;
        }
        for (const slot of witnessingSlots) {
            const key = String(slot);
            const list = levelState.revealState.revealedBySlot[key] ?? [];
            if (!list.includes(roomId)) {
                levelState.revealState.revealedBySlot[key] = [...list, roomId];
                changed = true;
            }
        }
    }
    return changed;
}

export function projectActiveBlueprintMap(
    game: GameRecord,
    memberSlots: number[],
    positions?: Record<string, string>
): void {
    const levels = game.dnd.campaignLevels;
    if (!levels) return;
    const levelState = levels.levelsById[levels.activeLevelId];
    if (!levelState) return;
    const constraints = requireLevelConstraints(game.dnd.scenarioId);
    const slots =
        memberSlots.length > 0
            ? memberSlots
            : Object.keys(game.dnd.explorationMap?.positions ?? {})
                  .map((k) => parseInt(k, 10))
                  .filter((n) => !Number.isNaN(n));
    const nextPositions = positions ?? game.dnd.explorationMap?.positions;
    game.dnd.explorationMap = projectLevelToExplorationMap(
        levelState,
        constraints,
        slots,
        nextPositions
    );
    syncExploredFromReveal(game.dnd.explorationMap, levelState.revealState);
}

export function revealRoomInActiveLevel(
    game: GameRecord,
    roomId: string,
    witnessingSlots: string[]
): boolean {
    const levels = game.dnd.campaignLevels;
    if (!levels || !game.dnd.explorationMap?.blueprintLevelId) return false;
    const levelState = levels.levelsById[levels.activeLevelId];
    if (!levelState) return false;

    const changed = addRoomsToRevealState(levelState, [roomId], witnessingSlots);
    const memberSlots = witnessingSlots.map((s) => parseInt(s, 10)).filter((n) => !Number.isNaN(n));
    projectActiveBlueprintMap(game, memberSlots);
    return changed;
}

export function updateEntityStateInActiveLevel(
    game: GameRecord,
    entityId: string,
    state: EntityRuntimeState
): boolean {
    const levels = game.dnd.campaignLevels;
    if (!levels) return false;
    const levelState = levels.levelsById[levels.activeLevelId];
    if (!levelState) return false;
    if (!levelState.blueprint.entities.some((e) => e.id === entityId)) return false;
    levelState.revealState.entityStates[entityId] = state;

    const constraints = requireLevelConstraints(game.dnd.scenarioId);
    const memberSlots = Object.keys(game.dnd.explorationMap?.positions ?? {}).map((k) =>
        parseInt(k, 10)
    );
    game.dnd.explorationMap = projectLevelToExplorationMap(
        levelState,
        constraints,
        memberSlots,
        game.dnd.explorationMap?.positions
    );
    return true;
}

export function persistBlueprintDoorStates(
    game: GameRecord,
    doorStates: Array<{ from: string; to: string; open: boolean }> | undefined
): void {
    const levelState = getActiveLevelState(game);
    if (!levelState || !doorStates?.length) return;
    for (const door of doorStates) {
        const from = door.from.trim();
        const to = door.to.trim();
        for (const conn of levelState.blueprint.connections) {
            if (
                (conn.from === from && conn.to === to) ||
                (conn.from === to && conn.to === from)
            ) {
                conn.doorOpen = door.open;
            }
        }
    }
}

export function hydrateCampaignLevels(game: GameRecord, scenario: Scenario): void {
    if (!scenarioUsesBlueprintLevels(scenario)) return;
    if (!game.dnd.campaignLevels) return;
    const constraints = requireLevelConstraints(scenario.id);
    const activeLevelId = game.dnd.campaignLevels.activeLevelId;
    const active = game.dnd.campaignLevels.levelsById[activeLevelId];
    if (!active) return;
    const memberSlots = Object.keys(game.dnd.sheets).map((k) => parseInt(k, 10));
    const validRoomIds = new Set(active.blueprint.rooms.map((r) => r.id));
    const startingRoomId = levelDefinitionFor(constraints, activeLevelId).startingRoomId;
    const positions: Record<string, string> = {};
    for (const slot of memberSlots) {
        const key = String(slot);
        const locId = game.dnd.explorationMap?.positions[key];
        if (locId && validRoomIds.has(locId)) {
            positions[key] = locId;
        } else {
            positions[key] = startingRoomId;
        }
    }
    game.dnd.explorationMap = projectLevelToExplorationMap(
        active,
        constraints,
        memberSlots,
        positions
    );
}

export function allKnownRoomIds(game: GameRecord): Set<string> {
    const ids = new Set<string>();
    const levels = game.dnd.campaignLevels;
    if (!levels) return ids;
    for (const state of Object.values(levels.levelsById)) {
        for (const room of state.blueprint.rooms) {
            ids.add(room.id);
        }
    }
    return ids;
}

export function isBlueprintMode(game: GameRecord): boolean {
    return game.dnd.campaignLevels?.mode === 'blueprint';
}

export function syncRevealStateFromExplorationMap(game: GameRecord): void {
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
