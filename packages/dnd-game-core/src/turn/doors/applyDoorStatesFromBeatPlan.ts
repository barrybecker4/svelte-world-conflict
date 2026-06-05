import type { GameRecord } from '../../types';
import type { PlayerBeatPlan } from '../plan/playerBeatPlan';
import { applyMapUpdate, prepareExplorationMapForRender } from '../../map/explorationMap';
import { connectionKey } from '../../map/directions/mapDirections';
import { findBlueprintConnection } from '../../level/blueprintMovement';
import {
    getActiveLevelState,
    persistBlueprintDoorStates,
    hydrateCampaignLevels,
    updateEntityStateInActiveLevel
} from '../../level/levelState';
import { getScenarioById } from '../../scenario/scenarios';

export type BeatPlanDoorState = { from: string; to: string; open: boolean };

/** Keep only door updates that match a connection on the current exploration map. */
export function normalizeBeatPlanDoorStates(
    game: GameRecord,
    doorStates: BeatPlanDoorState[] | undefined
): BeatPlanDoorState[] {
    const map = game.dnd.explorationMap;
    if (!map || !doorStates?.length) return [];

    const out: BeatPlanDoorState[] = [];
    for (const door of doorStates) {
        const from = door.from.trim();
        const to = door.to.trim();
        if (!from || !to || !map.locations[from] || !map.locations[to]) continue;
        const hasEdge = map.connections.some(
            (c) =>
                (c.from === from && c.to === to) || (c.from === to && c.to === from)
        );
        if (!hasEdge) continue;
        out.push({ from, to, open: door.open });
    }
    return out;
}

export function mergeDoorStates(
    beatPlanStates: BeatPlanDoorState[],
    bookkeepingStates: BeatPlanDoorState[] | undefined
): BeatPlanDoorState[] {
    const byKey = new Map<string, BeatPlanDoorState>();
    for (const state of beatPlanStates) {
        byKey.set(connectionKey(state.from, state.to), state);
    }
    for (const state of bookkeepingStates ?? []) {
        byKey.set(connectionKey(state.from, state.to), {
            from: state.from.trim(),
            to: state.to.trim(),
            open: state.open
        });
    }
    return [...byKey.values()];
}

/** Opening a secret edge also marks its secretDoor entities discovered for map nav. */
export function revealSecretDoorsForDoorStates(
    game: GameRecord,
    doorStates: BeatPlanDoorState[] | undefined
): boolean {
    const levelState = getActiveLevelState(game);
    if (!levelState || !doorStates?.length) return false;

    let changed = false;
    for (const door of doorStates) {
        if (!door.open) continue;
        const from = door.from.trim();
        const to = door.to.trim();
        const bpConn = findBlueprintConnection(levelState.blueprint, from, to);
        if (!bpConn?.secret) continue;

        for (const entity of levelState.blueprint.entities) {
            if (entity.kind !== 'secretDoor') continue;
            if (entity.roomId !== from && entity.roomId !== to) continue;
            const current = levelState.revealState.entityStates[entity.id];
            if (current === 'opened' || current === 'discovered') continue;
            if (updateEntityStateInActiveLevel(game, entity.id, 'discovered')) {
                changed = true;
            }
        }
    }
    return changed;
}

/** Apply validated door state changes from the player beat plan before movement. */
export function applyDoorStatesFromBeatPlan(
    game: GameRecord,
    plan: PlayerBeatPlan,
    witnessingSlots: number[]
): boolean {
    const doorStates = normalizeBeatPlanDoorStates(game, plan.doorStates);
    if (doorStates.length === 0) return false;

    const map = game.dnd.explorationMap;
    if (!map) return false;

    applyMapUpdate(map, { doorStates }, witnessingSlots);
    persistBlueprintDoorStates(game, doorStates);
    revealSecretDoorsForDoorStates(game, doorStates);

    const scenario = getScenarioById(game.dnd.scenarioId);
    if (scenario) {
        hydrateCampaignLevels(game, scenario);
        prepareExplorationMapForRender(map);
    }
    return true;
}
