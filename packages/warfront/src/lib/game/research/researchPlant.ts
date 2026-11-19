import {
    RESEARCH_PROJECTS,
    type ResearchProjectId
} from '#lib/game/constants/researchProjects.js';
import { canContinueResearch, canStartResearch } from '#lib/game/constants/researchEligibility.js';
import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import {
    effectiveStructureMaxHp,
    effectiveUnitMaxHp,
    hpTopUpForStructure,
    hpTopUpForUnit,
    projectAffectsMaxHp
} from '#lib/game/research/researchEffects.js';
import type { StructureState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { isStructureComplete, sortedIds } from '#lib/game/simulation/entityHelpers.js';
import type { DrainRequest } from '#lib/game/simulation/economy/factorySpawn.js';

/** True when the structure is a completed Research Plant owned by the given seat. */
export function isCompletedOwnedResearchPlant(
    structure: StructureState,
    localSlotIndex: number
): boolean {
    return (
        structure.owner === localSlotIndex &&
        structure.type === 'researchPlant' &&
        isStructureComplete(structure) &&
        STRUCTURE_TYPES[structure.type].researchRate > 0
    );
}

/**
 * True when selection is exactly one completed Research Plant owned by the local player
 * (opens the tech tree instead of the command panel).
 */
export function shouldOpenTechTreeForSelection(
    state: WarfrontState,
    ids: Set<string>,
    localSlotIndex: number | null
): boolean {
    if (localSlotIndex === null || ids.size !== 1) return false;
    const id = ids.values().next().value;
    if (!id) return false;
    const structure = state.structures[id];
    return !!structure && isCompletedOwnedResearchPlant(structure, localSlotIndex);
}

/**
 * Hide the command panel when the only selected entity is a completed owned Research Plant
 * (and no units are selected).
 */
export function shouldHideCommandPanelForResearchPlant(
    structure: StructureState | null | undefined,
    unitCount: number,
    localSlotIndex: number | null
): boolean {
    if (localSlotIndex === null || unitCount > 0 || !structure) return false;
    return isCompletedOwnedResearchPlant(structure, localSlotIndex);
}

/** True when the player has at least one completed Research Plant. */
export function hasCompletedResearchPlant(state: WarfrontState, slotIndex: number): boolean {
    return countCompletedResearchPlants(state, slotIndex) > 0;
}

/** Count of completed Research Plants for a player (each contributes capacity). */
export function countCompletedResearchPlants(state: WarfrontState, slotIndex: number): number {
    let count = 0;
    for (const s of Object.values(state.structures)) {
        if (isCompletedOwnedResearchPlant(s, slotIndex)) count++;
    }
    return count;
}

/**
 * Activate or deactivate a research project for a player.
 * Shared by human setResearchProject actions and AI research management.
 * @returns true when state changed
 */
export function setResearchActive(
    state: WarfrontState,
    slotIndex: number,
    projectId: ResearchProjectId,
    active: boolean
): boolean {
    const research = state.research[slotIndex];
    if (!research || state.phase !== 'playing') return false;

    if (!active) {
        const idx = research.active.indexOf(projectId);
        if (idx < 0) return false;
        research.active.splice(idx, 1);
        return true;
    }

    if (research.active.includes(projectId)) return false;
    if (!hasCompletedResearchPlant(state, slotIndex)) return false;
    if (!canStartResearch(research.unlocked, projectId)) return false;
    research.active.push(projectId);
    return true;
}

/**
 * Queue collective Research Plant drain: capacity split equally across active projects.
 * Completing a project unlocks it and tops up HP when max HP increased.
 */
export function queueResearchDrain(
    state: WarfrontState,
    capacity: number,
    unlocked: ReadonlySet<string>,
    research: WarfrontState['research'][number],
    dtSec: number,
    slot: number,
    requests: DrainRequest[]
): void {
    research.active = research.active.filter(
        projectId => !unlocked.has(projectId) && canContinueResearch(unlocked, projectId)
    );
    const active = research.active;
    if (capacity <= 0 || active.length === 0) return;

    const ratePerProject = capacity / active.length;
    for (const projectId of active) {
        const project = RESEARCH_PROJECTS[projectId];
        requests.push({
            mass: 0,
            energy: 0,
            apply: stall =>
                advanceResearchProgress(
                    state,
                    slot,
                    research,
                    projectId,
                    project.cost,
                    ratePerProject,
                    dtSec,
                    stall
                )
        });
    }
}

function advanceResearchProgress(
    state: WarfrontState,
    slot: number,
    research: WarfrontState['research'][number],
    projectId: ResearchProjectId,
    cost: number,
    ratePerProject: number,
    dtSec: number,
    stall: number
): void {
    if (!research.active.includes(projectId)) return;
    const current = research.progress[projectId] ?? 0;
    const next = current + ((ratePerProject * dtSec) / cost) * stall;
    if (next < 1) {
        research.progress[projectId] = next;
        return;
    }
    const before = [...research.unlocked];
    research.unlocked.push(projectId);
    delete research.progress[projectId];
    const idx = research.active.indexOf(projectId);
    if (idx >= 0) research.active.splice(idx, 1);
    applyResearchHpTopUp(state, slot, projectId, before);
}

/** After a project unlocks, top up HP on owned entities whose max HP increased. */
function applyResearchHpTopUp(
    state: WarfrontState,
    slot: number,
    projectId: ResearchProjectId,
    unlockedBefore: readonly ResearchProjectId[]
): void {
    if (!projectAffectsMaxHp(projectId)) return;
    const unlockedAfter = state.research[slot]?.unlocked ?? [];

    for (const id of sortedIds(state.units)) {
        const unit = state.units[id]!;
        if (unit.owner !== slot) continue;
        const gain = hpTopUpForUnit(unit.type, unlockedBefore, unlockedAfter);
        if (gain <= 0) continue;
        const maxHp = effectiveUnitMaxHp(unit.type, unlockedAfter);
        unit.hp = Math.min(maxHp, unit.hp + gain);
    }

    for (const id of sortedIds(state.structures)) {
        const structure = state.structures[id]!;
        if (structure.owner !== slot) continue;
        const gain = hpTopUpForStructure(structure.type, unlockedBefore, unlockedAfter);
        if (gain <= 0) continue;
        const maxHp = effectiveStructureMaxHp(structure.type, unlockedAfter);
        structure.hp = Math.min(maxHp, structure.hp + gain);
    }
}
