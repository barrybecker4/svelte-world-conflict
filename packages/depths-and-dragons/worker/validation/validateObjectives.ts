import type { BookkeepingDiff } from '@dnd/game-core/bookkeeping/schema';
import { getScenarioById } from '@dnd/game-core/scenario/scenarios';
import { isPrimaryCompletionGateSatisfied } from '@dnd/game-core/scenario/primaryCompletionGate';
import type { BookkeepingValidationContext, BookkeepingValidationWarning } from './types';

export function validateObjectives(
    diff: BookkeepingDiff,
    ctx: BookkeepingValidationContext
): BookkeepingValidationWarning[] {
    const warnings: BookkeepingValidationWarning[] = [];
    const beatPlan = ctx.beatPlan;
    if (!beatPlan) return warnings;

    const scenario = ctx.game ? getScenarioById(ctx.game.dnd.scenarioId) : undefined;
    const update = diff.objectiveUpdate;
    const primaryGateUnmet =
        ctx.game &&
        scenario?.primaryCompletionGate &&
        !isPrimaryCompletionGateSatisfied(ctx.game, scenario.primaryCompletionGate);

    if (primaryGateUnmet && update?.primaryComplete) {
        warnings.push({
            code: 'objectives_complete_primary_premature',
            message: `Primary objective "${scenario!.primaryObjective.id}" cannot complete yet — omit primaryComplete until the PRIMARY COMPLETION GATE in SCENARIO OBJECTIVES is satisfied`
        });
    }

    const plannedObjectives = beatPlan.objectivesComplete ?? [];
    if (plannedObjectives.length === 0) return warnings;

    const completedSubquests = new Set(
        [
            ...(update?.subquestComplete ? [update.subquestComplete.trim()] : []),
            ...(update?.subquestCompleteIds ?? []).map((id) => id.trim())
        ].filter(Boolean)
    );
    for (const objectiveId of plannedObjectives) {
        const id = objectiveId.trim();
        if (!id) continue;
        if (scenario && id === scenario.primaryObjective.id) {
            if (primaryGateUnmet) {
                warnings.push({
                    code: 'objectives_complete_primary_premature',
                    message: `Beat plan objectivesComplete includes primary "${id}" but the completion gate is not satisfied — omit primaryComplete and remove this id from objectivesComplete`
                });
                continue;
            }
            if (!update?.primaryComplete) {
                warnings.push({
                    code: 'objectives_complete_planned_not_in_diff',
                    message: `Beat plan objectivesComplete includes primary "${id}" but bookkeeping objectiveUpdate.primaryComplete is missing`
                });
            }
            continue;
        }
        if (!completedSubquests.has(id)) {
            warnings.push({
                code: 'objectives_complete_planned_not_in_diff',
                message: `Beat plan objectivesComplete includes "${id}" but bookkeeping objectiveUpdate.subquestComplete is missing that id`
            });
        }
    }

    return warnings;
}
