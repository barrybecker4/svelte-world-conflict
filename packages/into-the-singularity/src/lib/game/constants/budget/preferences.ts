import type { Industry } from '#lib/game/types.js';

export type BudgetPercentages = {
    rdPercent: number;
    marketingPercent: number;
    manufacturingPercent: number;
    engineeringPercent: number;
};

export type BudgetGuidance = [number, number, number, number];

export interface IndustryBudgetPreference {
    rdMin?: number;
    rdGuidance?: BudgetGuidance;
    marketingMin?: number;
    marketingGuidance?: BudgetGuidance;
    manufacturingMin?: number;
    manufacturingGuidance?: BudgetGuidance;
    engineeringMin?: number;
    engineeringGuidance?: BudgetGuidance;
    marketingOutlierBelow?: number;
    engMfgOutlierBelow?: number;
    manufacturingAdequatePercent?: number;
    engineeringAdequatePercent?: number;
}

const DEFAULT_MARKETING_OUTLIER_BELOW = 8;
const DEFAULT_ENG_MFG_OUTLIER_BELOW = 8;
const DEFAULT_MANUFACTURING_ADEQUATE_PERCENT = 5;
const DEFAULT_ENGINEERING_ADEQUATE_PERCENT = 7;

export function getMarketingOutlierBelow(prefs: IndustryBudgetPreference): number {
    return prefs.marketingOutlierBelow ?? DEFAULT_MARKETING_OUTLIER_BELOW;
}

export function getEngMfgOutlierBelow(prefs: IndustryBudgetPreference): number {
    return prefs.engMfgOutlierBelow ?? DEFAULT_ENG_MFG_OUTLIER_BELOW;
}

export function getManufacturingAdequatePercent(prefs: IndustryBudgetPreference): number {
    return prefs.manufacturingAdequatePercent ?? DEFAULT_MANUFACTURING_ADEQUATE_PERCENT;
}

export function getEngineeringAdequatePercent(prefs: IndustryBudgetPreference): number {
    return prefs.engineeringAdequatePercent ?? DEFAULT_ENGINEERING_ADEQUATE_PERCENT;
}

/**
 * Minimum marketing % at which weekly brand decay is zero (matches `getWeeklyBrandDecay` threshold).
 */
export function getMarketingPercentThresholdForZeroBrandDecay(industry: Industry): number {
    const prefs = INDUSTRY_BUDGET_PREFERENCES[industry];
    const minAdvisable = prefs.marketingGuidance != null ? prefs.marketingGuidance[1] : 5;
    return Math.max(getMarketingOutlierBelow(prefs), minAdvisable);
}

export const INDUSTRY_BUDGET_PREFERENCES: Record<Industry, IndustryBudgetPreference> = {
    ai_ml: {
        rdMin: 10,
        rdGuidance: [9, 15, 40, 70],
        marketingGuidance: [2, 5, 25, 60],
        engineeringGuidance: [5, 10, 30, 50],
        manufacturingGuidance: [1, 3, 15, 30]
    },
    robotics: {
        rdMin: 10,
        rdGuidance: [4, 10, 35, 60],
        marketingGuidance: [1, 5, 20, 45],
        manufacturingMin: 5,
        manufacturingGuidance: [8, 15, 40, 65],
        engineeringGuidance: [8, 15, 35, 58]
    },
    biotech: {
        rdMin: 20,
        rdGuidance: [18, 25, 50, 75],
        marketingGuidance: [1, 5, 20, 45],
        manufacturingMin: 3,
        manufacturingGuidance: [1, 5, 20, 40],
        engineeringGuidance: [1, 5, 20, 40]
    },
    energy: {
        rdMin: 5,
        rdGuidance: [4, 10, 30, 55],
        marketingGuidance: [1, 5, 15, 40],
        manufacturingMin: 5,
        manufacturingGuidance: [4, 10, 35, 60],
        engineeringGuidance: [4, 10, 30, 55]
    },
    finance: {
        rdMin: 5,
        rdGuidance: [2, 5, 20, 45],
        marketingGuidance: [4, 10, 30, 55],
        manufacturingGuidance: [0, 1, 10, 30],
        engineeringGuidance: [4, 10, 30, 55]
    },
    semiconductors: {
        rdMin: 15,
        rdGuidance: [12, 20, 40, 65],
        marketingGuidance: [1, 5, 20, 45],
        manufacturingMin: 10,
        manufacturingGuidance: [12, 20, 45, 70],
        engineeringGuidance: [8, 15, 35, 58],
        manufacturingAdequatePercent: 8,
        engineeringAdequatePercent: 10
    },
    consumer_tech: {
        rdMin: 5,
        rdGuidance: [4, 10, 30, 55],
        marketingMin: 10,
        marketingGuidance: [8, 15, 40, 65],
        manufacturingGuidance: [2, 5, 25, 50],
        engineeringGuidance: [1, 5, 25, 50]
    },
    defense: {
        rdMin: 10,
        rdGuidance: [4, 10, 30, 55],
        marketingGuidance: [0, 1, 10, 30],
        manufacturingMin: 5,
        manufacturingGuidance: [8, 15, 40, 65],
        engineeringGuidance: [8, 15, 35, 58],
        marketingOutlierBelow: 1
    }
};
