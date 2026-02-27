import type { MacroState } from '../../types';
import { calculateAIWorkforcePercentage } from './caps';

const TARGET_INFLATION = 0.02;
const TARGET_UNEMPLOYMENT = 0.04;
const REAL_RATE_TARGET = 0.02;
const SMOOTHING_FACTOR = 0.3;
const RATE_FLOOR = 0;
const RATE_CAP = 0.2;

function applyFiatInterestRates(macro: MacroState): void {
    const humanWorkforceWeight = 1 - calculateAIWorkforcePercentage(macro);
    let inflationComponent = 0.5 * (macro.inflationRate - TARGET_INFLATION);
    if (macro.debtToGdp > 1.2) {
        inflationComponent *= 0.5;
    }
    const unemploymentComponent = 0.5 * (macro.unemploymentRate - TARGET_UNEMPLOYMENT) * humanWorkforceWeight;
    const targetRate = macro.inflationRate + inflationComponent + unemploymentComponent + REAL_RATE_TARGET;
    const currentRate = macro.interestRate;
    macro.interestRate = currentRate * (1 - SMOOTHING_FACTOR) + targetRate * SMOOTHING_FACTOR;
    macro.interestRate = Math.max(RATE_FLOOR, Math.min(RATE_CAP, macro.interestRate));
}

export function updateInterestRates(macro: MacroState): void {
    const standard = macro.monetaryStandard;
    if (standard === 'fiat') {
        applyFiatInterestRates(macro);
        return;
    }
    if (standard === 'bitcoin') {
        macro.interestRate = 0;
        return;
    }
    const debtExcess = Math.min(1, Math.max(0, macro.debtToGdp - 1));
    macro.interestRate = 0.04 + 0.02 * debtExcess;
}
