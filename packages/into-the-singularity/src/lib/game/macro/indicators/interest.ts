import type { MacroState } from '../../types';

export const INTEREST_RATE_HISTORY_MAX_DAYS = 540;
const PEAK_MONTHS = 15;
const GAUSSIAN_SIGMA_SQ = 18;

function trimHistory(history: number[], maxDays: number): number[] {
    if (history.length <= maxDays) return history;
    return history.slice(-maxDays);
}

function computeWeightedAverage(history: number[]): number {
    let totalWeight = 0;
    let weightedSum = 0;
    const length = history.length;
    for (let i = 0; i < length; i++) {
        const daysAgo = length - i;
        const monthsAgo = daysAgo / 30;
        const distanceFromPeak = Math.abs(monthsAgo - PEAK_MONTHS);
        const weight = Math.exp(-Math.pow(distanceFromPeak, 2) / GAUSSIAN_SIGMA_SQ);
        const rate = history[i];
        weightedSum += rate * weight;
        totalWeight += weight;
    }
    if (totalWeight <= 0) return 0;
    return weightedSum / totalWeight;
}

export function updateEffectiveInterestRate(macro: MacroState): void {
    const history = macro.interestRateHistory;
    const trimmed = trimHistory(history, INTEREST_RATE_HISTORY_MAX_DAYS);
    macro.interestRateHistory = trimmed;
    if (trimmed.length === 0) {
        macro.effectiveInterestRate = macro.interestRate;
        return;
    }
    const weightedAverage = computeWeightedAverage(trimmed);
    macro.effectiveInterestRate = weightedAverage > 0 ? weightedAverage : macro.interestRate;
}
