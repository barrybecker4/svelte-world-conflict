import type { MacroState } from '../../types';
import type { GlobalAIPopulation } from '../../types/macro';

const SINGULARITY_GROWTH_MILESTONES = ['proto_agi', 'agi', 'asi', 'energy_free', 'singularity'];
const AI_PRODUCTIVITY_CAP = 2.0;

function getAITotal(macro: MacroState): number {
    const population = macro.globalAIPopulation as GlobalAIPopulation;
    return population?.total || 0;
}

function computeAIProductiveWorkforce(aiTotal: number): number {
    const multiplier = Math.min(AI_PRODUCTIVITY_CAP, 1.0 + (aiTotal / 1_000_000) * 0.1);
    return aiTotal * multiplier;
}

export function calculateAIWorkforcePercentage(macro: MacroState): number {
    const aiTotal = getAITotal(macro);
    const aiProductiveWorkforce = computeAIProductiveWorkforce(aiTotal);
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

export function getMaxGdpGrowthCap(macro: MacroState): number {
    const baseCap = 0.1;
    const aiWorkforcePercentage = calculateAIWorkforcePercentage(macro);
    const capFromAI = aiWorkforcePercentage * 0.4;
    const singularityCount = countSingularityMilestones(macro);
    const capFromMilestones = singularityCount * 0.12;
    return Math.min(1.0, baseCap + capFromAI + capFromMilestones);
}

export function getMaxUnemploymentCap(macro: MacroState): number {
    const baseCap = 0.5;
    const aiWorkforcePercentage = calculateAIWorkforcePercentage(macro);
    const capFromAI = aiWorkforcePercentage * 0.45;
    return Math.min(1.0, baseCap + capFromAI);
}
