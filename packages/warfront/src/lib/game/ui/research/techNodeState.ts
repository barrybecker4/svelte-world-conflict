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
