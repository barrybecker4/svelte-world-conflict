import type { GameRecord } from '../types';
import type { PlayerBeatPlan } from './playerBeatPlan';
import { applyMapUpdate, prepareExplorationMapForRender } from '../map/explorationMap';
import { connectionKey } from '../map/mapDirections';
import { persistBlueprintDoorStates, hydrateCampaignLevels } from '../level/levelState';
import { getScenarioById } from '../scenario/scenarios';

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

    const scenario = getScenarioById(game.dnd.scenarioId);
    if (scenario) {
        hydrateCampaignLevels(game, scenario);
        prepareExplorationMapForRender(map);
    }
    return true;
}
