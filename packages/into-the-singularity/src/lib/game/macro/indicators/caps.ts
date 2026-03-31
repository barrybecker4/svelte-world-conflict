import type { MacroState } from '../../types';
import { getMilestoneAIWorkforceShareMultiplier } from '../runtime/aiPopulation';

const SINGULARITY_GROWTH_MILESTONES = ['proto_agi', 'agi', 'asi', 'energy_free', 'singularity'];
const AI_PRODUCTIVITY_CAP = 4.0;

function getAITotal(macro: MacroState): number {
    return macro.globalAIPopulation?.total ?? 0;
}

function computeAIProductiveWorkforce(aiTotal: number): number {
    const multiplier = Math.min(AI_PRODUCTIVITY_CAP, 1.0 + (aiTotal / 1_000_000) * 0.1);
    return aiTotal * multiplier;
}

export function calculateAIWorkforcePercentage(macro: MacroState): number {
    const aiTotal = getAITotal(macro);
    const aiProductiveWorkforce =
        computeAIProductiveWorkforce(aiTotal) * getMilestoneAIWorkforceShareMultiplier(macro);
    const laborForce = macro.laborForce;
    const totalWorkforce = laborForce + aiProductiveWorkforce;
    if (totalWorkforce === 0) return 0;
    const percentage = aiProductiveWorkforce / totalWorkforce;
    return Math.max(0, Math.min(1, percentage));
}

function countSingularityMilestones(macro: MacroState): number {
    const achieved = macro.achievedMilestones;
    return SINGULARITY_GROWTH_MILESTONES.filter(id => achieved.includes(id)).length;
}

/** Max quarterly real output growth (decimal). 3.0 = 300%, allowing post-singularity explosive growth. */
const MAX_QUARTERLY_GROWTH_CAP = 3.0;

export function getMaxGdpGrowthCap(macro: MacroState): number {
    const baseCap = 0.1;
    const aiWorkforcePercentage = calculateAIWorkforcePercentage(macro);
    const capFromAI = aiWorkforcePercentage * 0.4;
    const singularityCount = countSingularityMilestones(macro);
    const capFromMilestones = singularityCount * 0.4;
    return Math.min(MAX_QUARTERLY_GROWTH_CAP, baseCap + capFromAI + capFromMilestones);
}

export function getMaxUnemploymentCap(macro: MacroState): number {
    const baseCap = 0.5;
    const aiWorkforcePercentage = calculateAIWorkforcePercentage(macro);
    const capFromAI = aiWorkforcePercentage * 0.45;
    return Math.min(1.0, baseCap + capFromAI);
}
