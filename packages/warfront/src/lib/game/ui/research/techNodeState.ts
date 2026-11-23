import type { ResearchProjectId } from '#lib/game/constants/researchProjects.js';
import { canStartResearch, hasResearch } from '#lib/game/constants/researchEligibility.js';

export type TechNodeState = 'done' | 'researching' | 'available' | 'locked';

/** Visual / interaction state for a tech-tree node. */
export function techNodeState(
    unlocked: readonly ResearchProjectId[],
    researchingIds: ReadonlySet<string>,
    id: ResearchProjectId
): TechNodeState {
    if (hasResearch(unlocked, id)) return 'done';
    if (researchingIds.has(id)) return 'researching';
    if (canStartResearch(unlocked, id)) return 'available';
    return 'locked';
}

/** Toggles sent to the server but not yet reflected in `research.active`. */
export interface PendingResearchToggles {
    start: ReadonlySet<string>;
    stop: ReadonlySet<string>;
}

/** Server-active projects with not-yet-echoed starts added and stops removed (optimistic HUD). */
export function effectiveResearchingIds(
    active: readonly string[],
    unlocked: readonly ResearchProjectId[],
    pending: PendingResearchToggles
): Set<string> {
    const ids = new Set(active);
    for (const id of pending.start) {
        if (!hasResearch(unlocked, id as ResearchProjectId)) ids.add(id);
    }
    for (const id of pending.stop) ids.delete(id);
    return ids;
}

/** Drop pending toggles the server has applied (or made moot by finishing the project). */
export function settlePendingResearch(
    active: readonly string[],
    unlocked: readonly ResearchProjectId[],
    pending: PendingResearchToggles
): PendingResearchToggles {
    const activeSet = new Set(active);
    const done = (id: string) => hasResearch(unlocked, id as ResearchProjectId);
    return {
        start: new Set([...pending.start].filter(id => !activeSet.has(id) && !done(id))),
        stop: new Set([...pending.stop].filter(id => activeSet.has(id)))
    };
}
