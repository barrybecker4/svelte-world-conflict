import type {
    Scenario,
    ScenarioObjectiveProgress,
    ScenarioObjective,
    DndGameState
} from '../types';

export function createInitialObjectiveProgress(): ScenarioObjectiveProgress {
    return {
        primaryComplete: false,
        subquestsComplete: [],
        revealedObjectiveIds: []
    };
}

export function allScenarioObjectiveIds(scenario: Scenario): string[] {
    return [
        scenario.primaryObjective.id,
        ...scenario.subquestObjectives.map((o) => o.id)
    ];
}

export function isValidObjectiveId(scenario: Scenario, id: string): boolean {
    return allScenarioObjectiveIds(scenario).includes(id);
}

export type ObjectiveProgressLike = Omit<ScenarioObjectiveProgress, 'revealedObjectiveIds'> & {
    revealedObjectiveIds?: string[];
    subquestsComplete?: string[];
};

export function migrateRevealedObjectives(
    progress: ObjectiveProgressLike,
    scenario: Scenario
): ScenarioObjectiveProgress {
    const base = normalizeObjectiveProgressFields(progress);
    if (progress.revealedObjectiveIds !== undefined) {
        return base;
    }
    return {
        ...base,
        revealedObjectiveIds: allScenarioObjectiveIds(scenario)
    };
}

function normalizeObjectiveProgressFields(
    progress: ObjectiveProgressLike
): ScenarioObjectiveProgress {
    return {
        primaryComplete: progress.primaryComplete ?? false,
        subquestsComplete: progress.subquestsComplete ?? [],
        revealedObjectiveIds: progress.revealedObjectiveIds ?? [],
        outcome: progress.outcome,
        epilogueDelivered: progress.epilogueDelivered
    };
}

export function normalizeObjectiveProgress(
    progress: ObjectiveProgressLike | undefined,
    scenario?: Scenario
): ScenarioObjectiveProgress {
    if (!progress) return createInitialObjectiveProgress();
    if (scenario) return migrateRevealedObjectives(progress, scenario);
    return normalizeObjectiveProgressFields(progress);
}

export function isObjectiveRevealed(progress: ObjectiveProgressLike, id: string): boolean {
    return (progress.revealedObjectiveIds ?? []).includes(id);
}

function revealObjectiveId(
    revealed: string[],
    scenario: Scenario,
    id: string | undefined
): string[] {
    if (!id || !isValidObjectiveId(scenario, id)) return revealed;
    if (revealed.includes(id)) return revealed;
    return [...revealed, id];
}

export interface ObjectiveUpdateInput {
    primaryComplete?: boolean;
    subquestComplete?: string;
    objectiveReveal?: string;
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
        revealedObjectiveIds: [...(progress.revealedObjectiveIds ?? [])],
        outcome: progress.outcome,
        epilogueDelivered: progress.epilogueDelivered
    };

    if (update.objectiveReveal) {
        next.revealedObjectiveIds = revealObjectiveId(
            next.revealedObjectiveIds,
            scenario,
            update.objectiveReveal
        );
    }

    if (update.primaryComplete && !next.primaryComplete) {
        next.primaryComplete = true;
        next.revealedObjectiveIds = revealObjectiveId(
            next.revealedObjectiveIds,
            scenario,
            scenario.primaryObjective.id
        );
    }

    if (update.subquestComplete) {
        const valid = scenario.subquestObjectives.some((o) => o.id === update.subquestComplete);
        if (valid && !next.subquestsComplete.includes(update.subquestComplete)) {
            next.subquestsComplete.push(update.subquestComplete);
            next.revealedObjectiveIds = revealObjectiveId(
                next.revealedObjectiveIds,
                scenario,
                update.subquestComplete
            );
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

export function ensureObjectiveProgress(
    dnd: DndGameState,
    scenario?: Scenario
): ScenarioObjectiveProgress {
    if (!dnd.objectiveProgress) {
        dnd.objectiveProgress = createInitialObjectiveProgress();
    } else {
        dnd.objectiveProgress = normalizeObjectiveProgress(dnd.objectiveProgress, scenario);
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

function objectiveVisibilityTag(
    progress: ScenarioObjectiveProgress,
    id: string
): string {
    return isObjectiveRevealed(progress, id)
        ? ' [REVEALED TO PLAYERS]'
        : ' [HIDDEN FROM PLAYERS]';
}

export function formatObjectivesForPrompt(
    scenario: Scenario | undefined,
    progress: ObjectiveProgressLike | undefined
): string {
    if (!scenario) return '(no scenario objectives)';

    const prog = normalizeObjectiveProgress(progress, scenario);
    const primaryDone = prog.primaryComplete ? ' [COMPLETE]' : '';
    const primaryVis = objectiveVisibilityTag(prog, scenario.primaryObjective.id);
    const primary = `PRIMARY (required for victory)${primaryDone}${primaryVis} (id: ${scenario.primaryObjective.id}): ${scenario.primaryObjective.title} — ${scenario.primaryObjective.description}`;

    const subquests = scenario.subquestObjectives
        .map((o: ScenarioObjective) => {
            const done = prog.subquestsComplete.includes(o.id) ? ' [COMPLETE]' : '';
            const vis = objectiveVisibilityTag(prog, o.id);
            return `- ${o.title}${done}${vis} (id: ${o.id}): ${o.description}`;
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
    progress: ObjectiveProgressLike | undefined
): string {
    if (!scenario) return '';
    const prog = normalizeObjectiveProgress(progress, scenario);
    const parts: string[] = [];
    if (
        isObjectiveRevealed(prog, scenario.primaryObjective.id) &&
        !prog.primaryComplete
    ) {
        parts.push(scenario.primaryObjective.title);
    }
    for (const sq of scenario.subquestObjectives) {
        if (
            isObjectiveRevealed(prog, sq.id) &&
            !prog.subquestsComplete.includes(sq.id)
        ) {
            parts.push(sq.title);
        }
    }
    return parts.join(' ');
}
