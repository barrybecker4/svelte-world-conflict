import type { ResearchProjectId } from '#lib/game/constants/researchProjects.js';
import { canStartResearch } from '#lib/game/constants/researchEligibility.js';
import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
import type { AiView } from '#lib/game/ai/aiView.js';
import {
    countCompletedResearchPlants,
    setResearchActive
} from '#lib/game/research/researchPlant.js';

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

    const plantCount = countCompletedResearchPlants(state, slot);
    if (plantCount === 0) return;

    const unlocked = research.unlocked;
    while (research.active.length < plantCount) {
        let added = false;
        for (const projectId of RESEARCH_PRIORITIES) {
            if (research.active.includes(projectId)) continue;
            if (!canStartResearch(unlocked, projectId)) continue;
            if (!setResearchActive(state, slot, projectId, true)) continue;
            added = true;
            break;
        }
        if (!added) break;
    }
}
