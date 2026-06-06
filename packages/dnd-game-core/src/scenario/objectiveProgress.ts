import type {
    Scenario,
    ScenarioObjectiveProgress,
    ScenarioObjective,
    DndGameState
} from '../types';
import { formatPrimaryCompletionGateForPrompt } from './primaryCompletionGate';

export function createInitialObjectiveProgress(): ScenarioObjectiveProgress {
    return {
        primaryComplete: false,
        subquestsComplete: [],
        revealedObjectiveIds: [],
        customObjectives: []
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
    customObjectives?: ScenarioObjective[];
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
        customObjectives: progress.customObjectives ?? [],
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

export interface CustomObjectiveInput {
    id: string;
    title: string;
    description: string;
}

export interface ObjectiveUpdateInput {
    primaryComplete?: boolean;
    subquestComplete?: string;
    subquestCompleteIds?: string[];
    objectiveReveal?: string;
    objectiveRevealIds?: string[];
    customObjectivesAdd?: CustomObjectiveInput[];
    scenarioFailed?: boolean;
    failureConditionId?: string;
}

export function slugifyObjectiveText(text: string): string {
    const slug = text
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 80);
    return slug || 'custom-objective';
}

export function uniqueCustomObjectiveId(
    baseId: string,
    progress: ScenarioObjectiveProgress,
    scenario?: Scenario
): string {
    const taken = new Set([
        ...(scenario ? allScenarioObjectiveIds(scenario) : []),
        ...(progress.customObjectives ?? []).map((o) => o.id),
        ...progress.revealedObjectiveIds
    ]);
    if (!taken.has(baseId)) return baseId;
    for (let i = 2; i < 100; i++) {
        const candidate = `${baseId}-${i}`;
        if (!taken.has(candidate)) return candidate;
    }
    return `${baseId}-${Date.now()}`;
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
        customObjectives: [...(progress.customObjectives ?? [])],
        outcome: progress.outcome,
        epilogueDelivered: progress.epilogueDelivered
    };

    const revealIds = [
        ...(update.objectiveRevealIds ?? []),
        ...(update.objectiveReveal ? [update.objectiveReveal] : [])
    ];
    for (const id of revealIds) {
        next.revealedObjectiveIds = revealObjectiveId(next.revealedObjectiveIds, scenario, id);
    }

    if (update.customObjectivesAdd?.length) {
        const custom = [...(next.customObjectives ?? [])];
        for (const entry of update.customObjectivesAdd) {
            const title = entry.title.trim();
            const description = entry.description.trim() || title;
            if (!title) continue;
            const baseId = entry.id.trim() || slugifyObjectiveText(title);
            const id = uniqueCustomObjectiveId(baseId, next, scenario);
            if (custom.some((o) => o.id === id)) continue;
            custom.push({ id, title, description });
            if (!next.revealedObjectiveIds.includes(id)) {
                next.revealedObjectiveIds = [...next.revealedObjectiveIds, id];
            }
        }
        next.customObjectives = custom;
    }

    if (update.primaryComplete && !next.primaryComplete) {
        next.primaryComplete = true;
        next.revealedObjectiveIds = revealObjectiveId(
            next.revealedObjectiveIds,
            scenario,
            scenario.primaryObjective.id
        );
    }

    const subquestIds = [
        ...(update.subquestComplete ? [update.subquestComplete] : []),
        ...(update.subquestCompleteIds ?? [])
    ];
    for (const rawId of subquestIds) {
        const id = rawId.trim();
        if (!id) continue;
        const valid = scenario.subquestObjectives.some((o) => o.id === id);
        if (valid && !next.subquestsComplete.includes(id)) {
            next.subquestsComplete.push(id);
            next.revealedObjectiveIds = revealObjectiveId(next.revealedObjectiveIds, scenario, id);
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

    const custom = (prog.customObjectives ?? [])
        .map((o) => {
            const vis = objectiveVisibilityTag(prog, o.id);
            return `- ${o.title}${vis} (id: ${o.id}): ${o.description}`;
        })
        .join('\n');

    const customBlock = custom
        ? `\n\nCUSTOM OBJECTIVES (player-added; use these ids in objectiveReveal or customObjectivesAdd):\n${custom}`
        : '';
    const gateBlock = formatPrimaryCompletionGateForPrompt(scenario);

    return `${primary}\n\nSUBQUESTS (optional; weave in when natural; never required to win):\n${subquests}\n\nFAILURE CONDITIONS (end scenario if clearly met):\n${failures}${customBlock}${gateBlock}`;
}

/** Objectives the party has discovered — safe for OOC answers about what players know. */
export function formatObjectivesKnownToPartyForPrompt(
    scenario: Scenario | undefined,
    progress: ObjectiveProgressLike | undefined
): string {
    if (!scenario) return '(none — no scenario objectives)';

    const prog = normalizeObjectiveProgress(progress, scenario);
    const lines: string[] = [];

    if (isObjectiveRevealed(prog, scenario.primaryObjective.id)) {
        const done = prog.primaryComplete ? ' [COMPLETE]' : '';
        lines.push(
            `PRIMARY${done}: ${scenario.primaryObjective.title} — ${scenario.primaryObjective.description} (id: ${scenario.primaryObjective.id})`
        );
    }

    for (const o of scenario.subquestObjectives) {
        if (!isObjectiveRevealed(prog, o.id)) continue;
        const done = prog.subquestsComplete.includes(o.id) ? ' [COMPLETE]' : '';
        lines.push(`- ${o.title}${done}: ${o.description} (id: ${o.id})`);
    }

    for (const o of prog.customObjectives ?? []) {
        if (!isObjectiveRevealed(prog, o.id)) continue;
        lines.push(`- ${o.title}: ${o.description} (id: ${o.id})`);
    }

    if (lines.length === 0) {
        return '(none — the party has not discovered any scenario objectives yet)';
    }

    return lines.join('\n');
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
