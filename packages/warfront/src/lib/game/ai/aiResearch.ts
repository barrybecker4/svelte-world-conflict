import { canStartResearch, type ResearchProjectId } from '$lib/game/constants/researchProjects';
import { STRUCTURE_TYPES } from '$lib/game/constants/structureTypes';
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

/** Keep active.length up to plant count so each project runs at full single-plant speed. */
export function manageResearch(state: WarfrontState, view: AiView): void {
    if (!view.config.usesResearch) return;
    const slot = view.player.slotIndex;
    const research = state.research[slot];
    if (!research) return;

    let plantCount = 0;
    for (const plant of view.structures) {
        if (plant.type !== 'researchPlant' || !isStructureComplete(plant)) continue;
        if (STRUCTURE_TYPES[plant.type].researchRate <= 0) continue;
        plantCount++;
    }
    if (plantCount === 0) return;

    const unlocked = research.unlocked;
    while (research.active.length < plantCount) {
        let added = false;
        for (const projectId of RESEARCH_PRIORITIES) {
            if (research.active.includes(projectId)) continue;
            if (!canStartResearch(unlocked, projectId)) continue;
            research.active.push(projectId);
            added = true;
            break;
        }
        if (!added) break;
    }
}
