import type { BookkeepingDiff } from '../bookkeeping/schema';
import type { GameRecord, Scenario } from '../types';
import type { PlayerBeatPlan } from '../turn/plan/playerBeatPlan';
import { isPrimaryCompletionGateSatisfied } from './primaryCompletionGate';

export interface BeatPlanObjectiveCompletion {
    primaryComplete?: boolean;
    subquestIds: string[];
}

export function normalizeBeatPlanObjectivesComplete(
    scenario: Scenario | undefined,
    objectiveIds: string[] | undefined
): BeatPlanObjectiveCompletion {
    if (!scenario || !objectiveIds?.length) {
        return { subquestIds: [] };
    }

    const subquestIds = new Set(scenario.subquestObjectives.map((objective) => objective.id));
    const subquests: string[] = [];
    let primaryComplete = false;

    for (const raw of objectiveIds) {
        const id = raw.trim();
        if (!id) continue;
        if (id === scenario.primaryObjective.id) {
            primaryComplete = true;
            continue;
        }
        if (subquestIds.has(id) && !subquests.includes(id)) {
            subquests.push(id);
        }
    }

    return { primaryComplete: primaryComplete || undefined, subquestIds: subquests };
}

export function mergeObjectiveCompletionsIntoBookkeepingDiff(
    diff: BookkeepingDiff,
    scenario: Scenario | undefined,
    beatPlan: PlayerBeatPlan,
    game?: GameRecord
): BookkeepingDiff {
    const fromBeatPlan = normalizeBeatPlanObjectivesComplete(scenario, beatPlan.objectivesComplete);
    const gateBlocksPrimary =
        scenario?.primaryCompletionGate &&
        game &&
        !isPrimaryCompletionGateSatisfied(game, scenario.primaryCompletionGate);
    const hasPrimary = fromBeatPlan.primaryComplete === true && !gateBlocksPrimary;
    const subquestIds = fromBeatPlan.subquestIds;
    if (!hasPrimary && subquestIds.length === 0) return diff;

    const existingSubquests = [
        ...(diff.objectiveUpdate?.subquestComplete
            ? [diff.objectiveUpdate.subquestComplete]
            : []),
        ...(diff.objectiveUpdate?.subquestCompleteIds ?? [])
    ];
    const mergedSubquests = [...new Set([...existingSubquests, ...subquestIds])];

    return {
        ...diff,
        objectiveUpdate: {
            ...diff.objectiveUpdate,
            primaryComplete: diff.objectiveUpdate?.primaryComplete || hasPrimary || undefined,
            subquestComplete: mergedSubquests[0],
            subquestCompleteIds:
                mergedSubquests.length > 1 ? mergedSubquests.slice(1) : undefined
        }
    };
}
