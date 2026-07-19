import { STRUCTURE_TYPES } from '$lib/game/constants/structureTypes';
import type { ResearchProjectId } from '$lib/game/constants/researchProjects';
import type { StructureState, WarfrontState } from '$lib/game/entities/gameTypes';
import { isStructureComplete } from '$lib/game/simulation/entityHelpers';

/**
 * Pick which Research Plant should work a project when started from the tech tree overlay.
 * Prefer: already on that project → idle (lowest id) → preempt closest-to-done.
 */
export function pickResearchPlantForProject(
    state: WarfrontState,
    slotIndex: number,
    projectId: ResearchProjectId,
    selectedStructureId: string | null
): { structureId: string } | { reason: 'noPlant' } {
    if (selectedStructureId) {
        const selected = state.structures[selectedStructureId];
        if (
            selected &&
            selected.owner === slotIndex &&
            STRUCTURE_TYPES[selected.type].researchRate > 0 &&
            isStructureComplete(selected)
        ) {
            return { structureId: selected.id };
        }
    }

    const plants: StructureState[] = [];
    for (const id of Object.keys(state.structures).sort()) {
        const s = state.structures[id]!;
        if (s.owner !== slotIndex) continue;
        if (STRUCTURE_TYPES[s.type].researchRate <= 0) continue;
        if (!isStructureComplete(s)) continue;
        plants.push(s);
    }

    if (plants.length === 0) return { reason: 'noPlant' };

    const already = plants.find(p => p.researchProjectId === projectId);
    if (already) return { structureId: already.id };

    const idle = plants.find(p => p.researchProjectId === null);
    if (idle) return { structureId: idle.id };

    let best = plants[0]!;
    let bestProgress = -1;
    const research = state.research[slotIndex];
    for (const plant of plants) {
        const current = plant.researchProjectId;
        const progress = current && research ? (research.progress[current] ?? 0) : 0;
        if (progress > bestProgress || (progress === bestProgress && plant.id < best.id)) {
            best = plant;
            bestProgress = progress;
        }
    }
    return { structureId: best.id };
}
