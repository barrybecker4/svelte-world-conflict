import type {
    Scenario,
    ScenarioObjectiveProgress,
    ScenarioObjective,
    DndGameState
} from '../types';

export function createInitialObjectiveProgress(): ScenarioObjectiveProgress {
    return {
        primaryComplete: false,
        subquestsComplete: []
    };
}

export interface ObjectiveUpdateInput {
    primaryComplete?: boolean;
    subquestComplete?: string;
    scenarioFailed?: boolean;
    failureConditionId?: string;
}

export function applyObjectiveUpdate(
    progress: ScenarioObjectiveProgress,
    scenario: Scenario | undefined,
    update: ObjectiveUpdateInput
): ScenarioObjectiveProgress {
    if (!scenario) return progress;

    const next: ScenarioObjectiveProgress = {
        primaryComplete: progress.primaryComplete,
        subquestsComplete: [...progress.subquestsComplete],
        outcome: progress.outcome,
        epilogueDelivered: progress.epilogueDelivered
    };

    if (update.primaryComplete && !next.primaryComplete) {
        next.primaryComplete = true;
    }

    if (update.subquestComplete) {
        const valid = scenario.subquestObjectives.some((o) => o.id === update.subquestComplete);
        if (valid && !next.subquestsComplete.includes(update.subquestComplete)) {
            next.subquestsComplete.push(update.subquestComplete);
        }
    }

    if (update.scenarioFailed && !next.primaryComplete) {
        const validFailure = scenario.failureConditions.some(
            (f) => f.id === update.failureConditionId
        );
        if (validFailure) {
            next.outcome = 'failure';
        }
    }

    return next;
}

export function ensureObjectiveProgress(dnd: DndGameState): ScenarioObjectiveProgress {
    if (!dnd.objectiveProgress) {
        dnd.objectiveProgress = createInitialObjectiveProgress();
    }
    return dnd.objectiveProgress;
}

export function isScenarioComplete(progress: ScenarioObjectiveProgress): boolean {
    return progress.primaryComplete || progress.outcome === 'failure';
}

export function pendingOutcome(progress: ScenarioObjectiveProgress): 'success' | 'failure' | null {
    if (progress.epilogueDelivered) return null;
    if (progress.primaryComplete) return 'success';
    if (progress.outcome === 'failure') return 'failure';
    return null;
}

export function formatObjectivesForPrompt(
    scenario: Scenario | undefined,
    progress: ScenarioObjectiveProgress | undefined
): string {
    if (!scenario) return '(no scenario objectives)';

    const prog = progress ?? createInitialObjectiveProgress();
    const primaryDone = prog.primaryComplete ? ' [COMPLETE]' : '';
    const primary = `PRIMARY (required for victory)${primaryDone}: ${scenario.primaryObjective.title} — ${scenario.primaryObjective.description}`;

    const subquests = scenario.subquestObjectives
        .map((o: ScenarioObjective) => {
            const done = prog.subquestsComplete.includes(o.id) ? ' [COMPLETE]' : '';
            return `- ${o.title}${done}: ${o.description}`;
        })
        .join('\n');

    const failures = scenario.failureConditions
        .map((f) => `- ${f.id}: ${f.description}`)
        .join('\n');

    return `${primary}\n\nSUBQUESTS (optional; weave in when natural; never required to win):\n${subquests}\n\nFAILURE CONDITIONS (end scenario if clearly met):\n${failures}`;
}

export function formatOutcomesForPrompt(scenario: Scenario | undefined): string {
    if (!scenario) return '(no outcomes defined)';
    return `SUCCESS EPILOGUE GUIDANCE (DM-only; do not read verbatim):\n${scenario.outcomes.success}\n\nFAILURE EPILOGUE GUIDANCE (DM-only):\n${scenario.outcomes.failure}`;
}

export function buildRagQueryBias(
    scenario: Scenario | undefined,
    progress: ScenarioObjectiveProgress | undefined
): string {
    if (!scenario) return '';
    const prog = progress ?? createInitialObjectiveProgress();
    const parts = [scenario.primaryObjective.title];
    for (const sq of scenario.subquestObjectives) {
        if (!prog.subquestsComplete.includes(sq.id)) {
            parts.push(sq.title);
        }
    }
    return parts.join(' ');
}
