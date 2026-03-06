import type { MacroState } from '$lib/game/types';
import { calculateTechBias, calculateWealthChangeRate } from '../../macroIndicatorsCalculations';
import { calculateAIWorkforcePercentage, getMaxGdpGrowthCap } from '../caps';
import { calculateAggregateWealth } from '../wealth';

export interface GdpGrowthComponents {
    baseGrowth: number;
    minimumGrowth: number;
    maximumGrowth: number;
    technologyGrowth: number;
    unemploymentDrag: number;
    interestRateDrag: number;
    wealthEffect: number;
}

export interface WealthStateUpdate {
    aggregateWealth: number;
    previousAggregateWealth: number;
    wealthChangeRate: number;
}

const BASE_GROWTH = 0.025;
const NEUTRAL_RATE = 0.03;

export function calculateWealthStateUpdate(macro: MacroState): WealthStateUpdate {
    const aggregateWealth = calculateAggregateWealth(macro);
    const wealthChangeRate = calculateWealthChangeRate(
        aggregateWealth,
        macro.previousAggregateWealth
    );

    return {
        aggregateWealth,
        previousAggregateWealth: aggregateWealth,
        wealthChangeRate
    };
}

export function applyWealthStateUpdate(
    macro: MacroState,
    wealthStateUpdate: WealthStateUpdate
): void {
    macro.aggregateWealth = wealthStateUpdate.aggregateWealth;
    macro.previousAggregateWealth = wealthStateUpdate.previousAggregateWealth;
    macro.wealthChangeRate = wealthStateUpdate.wealthChangeRate;
}

function calculateHumanWorkforceShare(macro: MacroState): number {
    return 1 - calculateAIWorkforcePercentage(macro);
}

function calculateUnemploymentDrag(macro: MacroState): number {
    return macro.unemploymentRate * -0.05 * calculateHumanWorkforceShare(macro);
}

function calculateInterestRateDrag(macro: MacroState): number {
    return -(macro.effectiveInterestRate - NEUTRAL_RATE) * 0.5;
}

export function calculateGdpGrowthComponents(
    macro: MacroState,
    wealthChangeRate: number
): GdpGrowthComponents {
    const techBias = calculateTechBias(macro);
    return {
        baseGrowth: BASE_GROWTH,
        minimumGrowth: techBias.minGrowthFloor,
        maximumGrowth: getMaxGdpGrowthCap(macro),
        technologyGrowth: techBias.techBias,
        unemploymentDrag: calculateUnemploymentDrag(macro),
        interestRateDrag: calculateInterestRateDrag(macro),
        wealthEffect: wealthChangeRate * 0.03
    };
}

export function calculateQuarterlyGrowthRate(
    macro: MacroState,
    components: GdpGrowthComponents
): number {
    const aiBoost = macro.aiProductivityGain * 0.45;
    const rawGrowthRate =
        components.baseGrowth +
        aiBoost +
        components.technologyGrowth +
        components.unemploymentDrag +
        components.interestRateDrag +
        components.wealthEffect;

    return Math.max(
        components.minimumGrowth,
        Math.min(components.maximumGrowth, rawGrowthRate)
    );
}
