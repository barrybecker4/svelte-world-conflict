import type { Industry } from '#lib/game/types.js';
import {
    getEngineeringAdequatePercent,
    getManufacturingAdequatePercent,
    INDUSTRY_BUDGET_PREFERENCES,
    type BudgetGuidance,
    type BudgetPercentages
} from './preferences';

const QUALITY_BRAND_CAP_BASE = 50;
const QUALITY_BRAND_RANGE_TO_95 = 45;
const QUALITY_BRAND_95_TO_100_RATIO = 1.2;

function getCapFromRatio(ratio: number): number {
    if (ratio <= 1) {
        return QUALITY_BRAND_CAP_BASE + QUALITY_BRAND_RANGE_TO_95 * ratio;
    }

    const extraRange = QUALITY_BRAND_95_TO_100_RATIO - 1;
    const extraPoints = (ratio - 1) * (5 / extraRange);
    return 95 + Math.min(5, extraPoints);
}

function getAverageRatio(values: number[]): number {
    const total = values.reduce((sum, value) => sum + value, 0);
    return total / values.length;
}

/** Scales multiplier from 0.9 at adequatePercent toward 1.1 (or similar) at 100% budget. adequatePercent must be below 100. */
export function getAboveAdequateMultiplier(percent: number, adequatePercent: number, maxIncrease: number): number {
    if (adequatePercent >= 100) {
        throw new Error(`adequatePercent must be less than 100 for above-adequate scaling, got ${adequatePercent}`);
    }

    return 0.9 + ((percent - adequatePercent) / (100 - adequatePercent)) * maxIncrease;
}

function getBelowAdequateMultiplier(
    percent: number,
    adequatePercent: number,
    baseline: number,
    adequateValue: number
): number {
    const range = adequateValue - baseline;
    return baseline + (percent / adequatePercent) * range;
}

export function getRecommendedRange(guidance: BudgetGuidance | undefined): [number, number] | undefined {
    if (guidance == null) {
        return undefined;
    }

    return [guidance[1], guidance[2]];
}

export function getMinAdvisable(guidance: BudgetGuidance | undefined, fallback: number): number {
    if (guidance == null) {
        return fallback;
    }

    return guidance[1];
}

export function getSpendingEffectivenessMultiplier(percent: number, minOrAdequate: number): number {
    if (minOrAdequate <= 0) {
        return 1;
    }

    return Math.min(1, percent / minOrAdequate);
}

export function getMaxAchievableQuality(
    budget: Pick<BudgetPercentages, 'engineeringPercent' | 'manufacturingPercent' | 'rdPercent'>,
    industry: Industry
): number {
    const preferences = INDUSTRY_BUDGET_PREFERENCES[industry];
    const engineeringAdequate = getEngineeringAdequatePercent(preferences);
    const manufacturingAdequate = getManufacturingAdequatePercent(preferences);
    const researchAdequate = getMinAdvisable(preferences.rdGuidance, preferences.rdMin ?? 10);
    const effectiveAllocation = getAverageRatio([
        budget.engineeringPercent / engineeringAdequate,
        budget.manufacturingPercent / manufacturingAdequate,
        budget.rdPercent / researchAdequate
    ]);
    return getCapFromRatio(effectiveAllocation);
}

export function getMaxAchievableBrand(budget: Pick<BudgetPercentages, 'marketingPercent'>, industry: Industry): number {
    const preferences = INDUSTRY_BUDGET_PREFERENCES[industry];
    const marketingAdequate = getMinAdvisable(preferences.marketingGuidance, 5);
    const ratio = budget.marketingPercent / marketingAdequate;
    return getCapFromRatio(ratio);
}

/**
 * Minimum marketing % so `getMaxAchievableBrand` is at least `targetCap` (inverse of `getCapFromRatio` for brand).
 * Uses the same curve as `getMaxAchievableBrand` / quality-brand caps in this module.
 */
export function getMinimumMarketingPercentForMaxAchievableBrandFloor(industry: Industry, targetCap: number): number {
    const preferences = INDUSTRY_BUDGET_PREFERENCES[industry];
    const marketingAdequate = getMinAdvisable(preferences.marketingGuidance, 5);
    if (marketingAdequate <= 0) {
        return 0;
    }
    const cap = Math.min(100, Math.max(0, targetCap));
    if (cap <= QUALITY_BRAND_CAP_BASE) {
        return 0;
    }
    if (cap <= QUALITY_BRAND_CAP_BASE + QUALITY_BRAND_RANGE_TO_95) {
        const ratio = (cap - QUALITY_BRAND_CAP_BASE) / QUALITY_BRAND_RANGE_TO_95;
        return ratio * marketingAdequate;
    }
    const extra = Math.min(5, cap - 95);
    const ratio = 1 + extra / (5 / (QUALITY_BRAND_95_TO_100_RATIO - 1));
    return ratio * marketingAdequate;
}

export function getManufacturingEfficiencyMultiplier(industry: Industry, manufacturingPercent: number): number {
    const preferences = INDUSTRY_BUDGET_PREFERENCES[industry];
    const adequatePercent = getManufacturingAdequatePercent(preferences);
    if (manufacturingPercent < adequatePercent) {
        return getBelowAdequateMultiplier(manufacturingPercent, adequatePercent, 0.2, 0.9);
    }

    return getAboveAdequateMultiplier(manufacturingPercent, adequatePercent, 0.2);
}

export function getEngineeringEfficiencyMultiplier(industry: Industry, engineeringPercent: number): number {
    const preferences = INDUSTRY_BUDGET_PREFERENCES[industry];
    const adequatePercent = getEngineeringAdequatePercent(preferences);
    if (engineeringPercent < adequatePercent) {
        return getBelowAdequateMultiplier(engineeringPercent, adequatePercent, 0.25, 0.9);
    }

    return getAboveAdequateMultiplier(engineeringPercent, adequatePercent, 0.15);
}
