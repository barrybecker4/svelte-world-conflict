import type { MacroState } from '../../types';
import { calculateAIWorkforcePercentage } from './caps';

const TARGET_INFLATION = 0.02;
const TARGET_UNEMPLOYMENT = 0.04;
const INFLATION_CAP = 0.15;
const RATE_CAP = 0.2;

function getInflationMomentum(inflationRate: number): number {
    if (inflationRate > 0.03) return 0.002;
    return -0.001;
}

export function updateExpectations(macro: MacroState): void {
    const momentum = getInflationMomentum(macro.inflationRate);
    macro.expectedInflation = Math.max(0, Math.min(INFLATION_CAP, macro.inflationRate + momentum));
    const humanWorkforcePercentage = 1 - calculateAIWorkforcePercentage(macro);
    const inflationDiff = macro.expectedInflation - TARGET_INFLATION;
    const unemploymentDiff = (macro.unemploymentRate - TARGET_UNEMPLOYMENT) * humanWorkforcePercentage;
    const expectedRateAdjustment = 0.5 * inflationDiff + 0.5 * unemploymentDiff;
    macro.expectedInterestRate = Math.max(0, Math.min(RATE_CAP, macro.interestRate + expectedRateAdjustment));
}
