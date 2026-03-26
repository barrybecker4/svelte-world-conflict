import type { MacroState } from '../../types';

const FEAR_INDEX_MEAN_REVERSION_RATE = 0.002;
const FEAR_INDEX_BASELINE = 20;
const POLITICAL_STABILITY_MEAN_REVERSION_RATE = 0.002;
const POLITICAL_STABILITY_BASELINE_NORMALIZED = 0.8;

export function updateFearIndexMeanReversion(macro: MacroState): void {
    const current = typeof macro.fearIndex === 'number' ? macro.fearIndex : FEAR_INDEX_BASELINE;
    const gap = FEAR_INDEX_BASELINE - current;
    const newValue = current + gap * FEAR_INDEX_MEAN_REVERSION_RATE;
    macro.fearIndex = Math.max(0, Math.min(100, newValue));
}

function getNormalizedStability(macro: MacroState): { current: number; isZeroToOne: boolean } {
    const raw =
        typeof macro.politicalStability === 'number'
            ? macro.politicalStability
            : POLITICAL_STABILITY_BASELINE_NORMALIZED;
    const isZeroToOne = raw <= 1;
    const current = isZeroToOne ? raw : raw / 100;
    return { current, isZeroToOne };
}

export function updatePoliticalStabilityMeanReversion(macro: MacroState): void {
    const { current, isZeroToOne } = getNormalizedStability(macro);
    const gap = POLITICAL_STABILITY_BASELINE_NORMALIZED - current;
    const newNormalized = current + gap * POLITICAL_STABILITY_MEAN_REVERSION_RATE;
    const clamped = Math.max(0, Math.min(1, newNormalized));
    macro.politicalStability = isZeroToOne ? clamped : clamped * 100;
}
