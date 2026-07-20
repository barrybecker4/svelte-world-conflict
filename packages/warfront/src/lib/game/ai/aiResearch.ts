import { canStartResearch, type ResearchProjectId } from '$lib/game/constants/researchProjects';
import type { WarfrontState } from '$lib/game/entities/gameTypes';
import type { AiView } from '$lib/game/ai/aiView';
import { isStructureComplete } from '$lib/game/simulation/entityHelpers';

/** Prefer economy → combat core → unlocks → tips. */
const RESEARCH_PRIORITIES: readonly ResearchProjectId[] = [
    'improvedExtraction',
    'efficientPower',
    'landHealth1',
    'landDamage1',
    'visionRange',
    'landHealth2',
    'landDamage2',
    'engineerEfficiency',
    'weaponRange',
    'rateOfFire',
    'movementSpeed',
    'heavyVehicles',
    'advancedDefense',
    'advancedArtillery',
    'structureHealth',
    'structureRange',
    'shieldGenerator',
    'plasmaEngine',
    'stormColossus',
    'infernalHowitzer'
];

export function manageResearch(state: WarfrontState, view: AiView): void {
    if (!view.config.usesResearch) return;
    const slot = view.player.slotIndex;
    const unlocked = state.research[slot]?.unlocked ?? [];

    for (const plant of view.structures) {
        if (plant.type !== 'researchPlant' || !isStructureComplete(plant) || plant.researchProjectId) continue;
        for (const projectId of RESEARCH_PRIORITIES) {
            if (!canStartResearch(unlocked, projectId)) continue;
            plant.researchProjectId = projectId;
            break;
        }
    }
}
