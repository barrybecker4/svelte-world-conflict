import { canResearch, type ResearchProjectId } from '$lib/game/constants/researchProjects';
import type { WarfrontState } from '$lib/game/entities/gameTypes';
import type { AiView } from '$lib/game/ai/aiView';
import { isStructureComplete } from '$lib/game/simulation/entityHelpers';

const RESEARCH_PRIORITIES: readonly ResearchProjectId[] = [
    'heavyVehicles',
    'improvedExtraction',
    'advancedDefense',
    'efficientPower',
    'advancedArtillery'
];

export function manageResearch(state: WarfrontState, view: AiView): void {
    if (!view.config.usesResearch) return;
    const slot = view.player.slotIndex;
    const unlocked = state.research[slot]?.unlocked ?? [];

    for (const plant of view.structures) {
        if (plant.type !== 'researchPlant' || !isStructureComplete(plant) || plant.researchProjectId) continue;
        for (const projectId of RESEARCH_PRIORITIES) {
            if (!canResearch(unlocked, projectId)) continue;
            plant.researchProjectId = projectId;
            break;
        }
    }
}
