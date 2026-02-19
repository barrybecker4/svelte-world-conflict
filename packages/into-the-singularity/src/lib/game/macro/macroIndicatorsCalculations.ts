// Pure calculation helpers for macro economic indicators

import type { MacroState } from '../types';
import type { ActiveEvent } from '../types/events';

export interface TechBiasResult {
    techBias: number;
    minGrowthFloor: number;
}

/**
 * Technology bias from milestones and game years.
 * Higher tech advancement raises trend growth floor and adds positive bias.
 */
export function calculateTechBias(macro: MacroState): TechBiasResult {
    const techBiasFromMilestones = (macro.achievedMilestones?.length ?? 0) * 0.004;
    const techBiasFromYears = (macro.yearsElapsed ?? 0) * 0.0025;
    const techBias = techBiasFromMilestones + techBiasFromYears;
    const rawTechFloor = -0.05 + (macro.achievedMilestones?.length ?? 0) * 0.005 + (macro.yearsElapsed ?? 0) * 0.002;
    const minGrowthFloor = Math.max(-0.05, Math.min(0.01, rawTechFloor));
    return { techBias, minGrowthFloor };
}

/**
 * Year-over-year wealth change rate, annualized (quarterly updates * 4).
 * Returns 0 when previousWealth is 0 or negative.
 */
export function calculateWealthChangeRate(currentWealth: number, previousWealth: number): number {
    if (previousWealth <= 0) return 0;
    const wealthChange = (currentWealth - previousWealth) / previousWealth;
    return wealthChange * 4;
}

/**
 * Effective quarterly growth multiplier from AI, milestones, and AGI/ASI regime.
 */
export function calculateEffectiveQuarterlyGrowthFactor(macro: MacroState): number {
    const techBoost = 1 + macro.aiProductivityGain * 0.5;
    const milestoneBoost = 1 + macro.achievedMilestones.length * 0.01;
    let factor = techBoost * milestoneBoost;
    if (macro.achievedMilestones.includes('asi')) {
        factor *= 1.2;
    } else if (macro.achievedMilestones.includes('agi')) {
        factor *= 1.1;
    }
    return factor;
}

/**
 * Fundamental-based sentiment from GDP growth, fear, rate expectations, unemployment.
 */
export function calculateFundamentalSentiment(macro: MacroState): number {
    const baseSentiment = 0.5;
    const growthImpact = macro.gdpGrowthRate * 10;
    const normalizedFear = macro.fearIndex / 100;
    const fearImpact = -normalizedFear * 0.5;
    const rateExpectationImpact = (macro.expectedInterestRate - macro.interestRate) * -5;
    const unemploymentImpact = -(macro.unemploymentRate - 0.05) * 2;
    return baseSentiment + growthImpact + fearImpact + rateExpectationImpact + unemploymentImpact;
}

/**
 * Sum fiat confidence delta from active event effects.
 * appliedEffects contains primary + secondary (no double-counting).
 */
export function sumFiatConfidenceFromEvents(activeEvents: ActiveEvent[], currentDate: Date): number {
    let total = 0;
    for (const activeEvent of activeEvents) {
        if (activeEvent.endDate && activeEvent.endDate <= currentDate) continue;
        for (const effect of activeEvent.appliedEffects ?? []) {
            if (effect.type === 'fiat_confidence_change') {
                total += effect.absolute ?? 0;
            }
        }
    }
    return total;
}
