import type { GameRecord } from '../../types';
import type { BookkeepingDiff } from '../schema';
import {
    appendBookkeepingLogEvents,
    applyBookkeepingCompanionsAndForces,
    applyBookkeepingMapChanges,
    applyBookkeepingObjectiveProgress,
    applyBookkeepingPartyRegroup,
    applyBookkeepingSheetDeltas,
    applyBookkeepingVisualEntities,
    ensureBookkeepingExplorationMap,
    finalizeBookkeepingCampaignMap,
    type ApplyBookkeepingOptions
} from './applyBookkeepingDiffSteps';
import { getScenarioById } from '../../scenario/scenarios';

export type { ApplyBookkeepingOptions };

export function applyBookkeepingDiff(
    game: GameRecord,
    diff: BookkeepingDiff,
    now: number,
    threadId: string,
    options?: ApplyBookkeepingOptions
): void {
    const scenario = getScenarioById(game.dnd.scenarioId);

    applyBookkeepingSheetDeltas(game, diff);
    appendBookkeepingLogEvents(game, diff.events, now, threadId);
    applyBookkeepingVisualEntities(game, diff, now, options?.oocOnlyBeat);
    ensureBookkeepingExplorationMap(game, scenario);
    applyBookkeepingMapChanges(game, diff, threadId, options);
    finalizeBookkeepingCampaignMap(game, scenario);
    applyBookkeepingPartyRegroup(game, diff, now, options);
    applyBookkeepingObjectiveProgress(game, diff, scenario);
    applyBookkeepingCompanionsAndForces(game, diff, threadId);
}
