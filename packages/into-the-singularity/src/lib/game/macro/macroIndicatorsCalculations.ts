// Pure calculation helpers for macro economic indicators

import type { MacroState } from '../types';
import type { ActiveEvent } from '../types/events';

/** Linear ease-in for multi-year gradual crises: scales recurring GDP/fiat hooks from 0 → 1 over the event span. */
function multiYearGdpFiatRampMultiplier(active: ActiveEvent, currentDate: Date): number {
    if (!active.rampLinearEaseIn || !active.endDate) return 1;
    const start = active.startDate.getTime();
    const end = active.endDate.getTime();
    if (end <= start) return 1;
    const t = (currentDate.getTime() - start) / (end - start);
    return Math.max(0, Math.min(1, t));
}

export interface TechBiasResult {
    techBias: number;
    minGrowthFloor: number;
}

export function calculateTechBias(macro: MacroState): TechBiasResult {
    const milestoneCount = macro.achievedMilestones?.length ?? 0;
    const yearsElapsed = macro.yearsElapsed ?? 0;
    const techBiasFromMilestones = milestoneCount * 0.004;
    const techBiasFromYears = yearsElapsed * 0.0025;
    const techBias = techBiasFromMilestones + techBiasFromYears;
    const rawTechFloor = -0.05 + milestoneCount * 0.005 + yearsElapsed * 0.002;
    const minGrowthFloor = Math.max(-0.05, Math.min(0.01, rawTechFloor));
    return { techBias, minGrowthFloor };
}

export function calculateWealthChangeRate(currentWealth: number, previousWealth: number): number {
    if (previousWealth <= 0) return 0;
    const wealthChange = (currentWealth - previousWealth) / previousWealth;
    return wealthChange * 4;
}

function milestoneGrowthMultiplier(macro: MacroState): number {
    if (macro.achievedMilestones.includes('asi')) return 1.2;
    if (macro.achievedMilestones.includes('agi')) return 1.1;
    return 1;
}

export function calculateEffectiveQuarterlyGrowthFactor(macro: MacroState): number {
    const techBoost = 1 + macro.aiProductivityGain * 0.5;
    const milestoneBoost = 1 + macro.achievedMilestones.length * 0.01;
    const baseFactor = techBoost * milestoneBoost;
    return baseFactor * milestoneGrowthMultiplier(macro);
}

export function calculateFundamentalSentiment(macro: MacroState): number {
    const baseSentiment = 0.5;
    /** Softer than ×10 so typical 4–5% growth does not park fundamental sentiment at the ceiling in year one. */
    const growthImpact = macro.gdpGrowthRate * 6.5;
    const normalizedFear = macro.fearIndex / 100;
    const fearImpact = -normalizedFear * 0.5;
    const rateExpectationImpact = (macro.expectedInterestRate - macro.interestRate) * -5;
    const unemploymentImpact = -(macro.unemploymentRate - 0.05) * 2;
    return baseSentiment + growthImpact + fearImpact + rateExpectationImpact + unemploymentImpact;
}

function sumFiatConfidenceFromEffects(effects: ActiveEvent['appliedEffects']): number {
    const list = effects ?? [];
    return list
        .filter(effect => effect.type === 'fiat_confidence_change')
        .reduce((sum, effect) => sum + (effect.absolute ?? 0), 0);
}

function fiatConfidenceDeltaForEvent(event: ActiveEvent, currentDate: Date): number {
    if (event.endDate && event.endDate <= currentDate) return 0;
    let delta = sumFiatConfidenceFromEffects(event.appliedEffects);
    if (event.rampLinearEaseIn) {
        delta *= multiYearGdpFiatRampMultiplier(event, currentDate);
    }
    return delta;
}

export function sumFiatConfidenceFromEvents(activeEvents: ActiveEvent[], currentDate: Date): number {
    return activeEvents.reduce((total, event) => total + fiatConfidenceDeltaForEvent(event, currentDate), 0);
}

function sumGdpChangeFromEffects(effects: ActiveEvent['appliedEffects']): number {
    const list = effects ?? [];
    return list.filter(effect => effect.type === 'gdp_change').reduce((sum, effect) => sum + (effect.absolute ?? 0), 0);
}

function gdpChangeDeltaForEvent(event: ActiveEvent, currentDate: Date): number {
    if (event.endDate && event.endDate <= currentDate) return 0;
    let delta = sumGdpChangeFromEffects(event.appliedEffects);
    if (event.rampLinearEaseIn) {
        delta *= multiYearGdpFiatRampMultiplier(event, currentDate);
    }
    return delta;
}

/** Sums `gdp_change` from non-expired active black-swan events (same expiry rules as fiat confidence). */
export function sumGdpChangeFromActiveEvents(activeEvents: ActiveEvent[], currentDate: Date): number {
    return activeEvents.reduce((total, event) => total + gdpChangeDeltaForEvent(event, currentDate), 0);
}
