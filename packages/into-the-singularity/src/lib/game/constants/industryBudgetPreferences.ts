// Industry-specific budget allocation preferences for efficiency calculation

import type { Industry } from '../types';
import { getReservePercent } from '../types';

/** [penalty, minAdvisable, optimal, bonus] - thresholds for allocation consequences */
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
    lobbyingMax?: number;
    /** Below this marketing %, brand decay applies (default 2) */
    marketingOutlierBelow?: number;
    /** Below this (engineering + manufacturing) %, quality decay applies (default 4) */
    engMfgOutlierBelow?: number;
    /** Manufacturing efficiency reaches 0.9 at this % (default 5). Below: interpolate from 0.3 at 0%. */
    manufacturingAdequatePercent?: number;
    /** Engineering efficiency reaches 0.9 at this % (default 7). Below: interpolate from 0.4 at 0%. */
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

export function getRecommendedRange(
    guidance: BudgetGuidance | undefined
): [number, number] | undefined {
    if (!guidance) return undefined;
    return [guidance[1], guidance[2]];
}

export function getMinAdvisable(guidance: BudgetGuidance | undefined, fallback: number): number {
    if (!guidance) return fallback;
    return guidance[1];
}

/** Spending effectiveness: 1.0 when percent >= minOrAdequate, else scales linearly. Used to reduce quality/brand gains when allocation is below industry norms. */
export function getSpendingEffectivenessMultiplier(percent: number, minOrAdequate: number): number {
    if (minOrAdequate <= 0) return 1;
    return Math.min(1, percent / minOrAdequate);
}

const QUALITY_BRAND_CAP_BASE = 50;
const QUALITY_BRAND_RANGE_TO_95 = 45;
const QUALITY_BRAND_95_TO_100_RATIO = 1.2;

/** Max achievable product quality (50-100). Ratio 1.0 (adequate) gives 95; ratio 1.2 gives 100. */
export function getMaxAchievableQuality(
    budget: {
        engineeringPercent: number;
        manufacturingPercent: number;
        rdPercent: number;
    },
    industry: Industry
): number {
    const prefs = INDUSTRY_BUDGET_PREFERENCES[industry];
    const engAdequate = getEngineeringAdequatePercent(prefs);
    const mfgAdequate = getManufacturingAdequatePercent(prefs);
    const rdMin = getMinAdvisable(prefs.rdGuidance, prefs.rdMin ?? 10);
    const engRatio = budget.engineeringPercent / engAdequate;
    const mfgRatio = budget.manufacturingPercent / mfgAdequate;
    const rdRatio = budget.rdPercent / rdMin;
    const effectiveAllocation = (engRatio + mfgRatio + rdRatio) / 3;
    if (effectiveAllocation <= 1) {
        return QUALITY_BRAND_CAP_BASE + QUALITY_BRAND_RANGE_TO_95 * effectiveAllocation;
    }
    return 95 + Math.min(5, (effectiveAllocation - 1) * (5 / (QUALITY_BRAND_95_TO_100_RATIO - 1)));
}

/** Max achievable brand strength (50-100). Ratio 1.0 (adequate) gives 95; ratio 1.2 gives 100. */
export function getMaxAchievableBrand(
    budget: { marketingPercent: number },
    industry: Industry
): number {
    const prefs = INDUSTRY_BUDGET_PREFERENCES[industry];
    const mktMin = getMinAdvisable(prefs.marketingGuidance, 5);
    const ratio = budget.marketingPercent / mktMin;
    if (ratio <= 1) {
        return QUALITY_BRAND_CAP_BASE + QUALITY_BRAND_RANGE_TO_95 * ratio;
    }
    return 95 + Math.min(5, (ratio - 1) * (5 / (QUALITY_BRAND_95_TO_100_RATIO - 1)));
}

export function getManufacturingEfficiencyMultiplier(industry: Industry, manufacturingPercent: number): number {
    const prefs = INDUSTRY_BUDGET_PREFERENCES[industry];
    const adequate = getManufacturingAdequatePercent(prefs);
    if (manufacturingPercent < adequate) {
        return 0.2 + (manufacturingPercent / adequate) * 0.7;
    }
    return 0.9 + ((manufacturingPercent - adequate) / (100 - adequate)) * 0.2;
}

export function getEngineeringEfficiencyMultiplier(industry: Industry, engineeringPercent: number): number {
    const prefs = INDUSTRY_BUDGET_PREFERENCES[industry];
    const adequate = getEngineeringAdequatePercent(prefs);
    if (engineeringPercent < adequate) {
        return 0.25 + (engineeringPercent / adequate) * 0.65;
    }
    return 0.9 + ((engineeringPercent - adequate) / (100 - adequate)) * 0.15;
}

export const INDUSTRY_BUDGET_PREFERENCES: Record<Industry, IndustryBudgetPreference> = {
    ai_ml: {
        rdMin: 10,
        rdGuidance: [9, 15, 40, 70],
        marketingGuidance: [2, 5, 25, 60],
        engineeringGuidance: [5, 10, 30, 50],
        manufacturingGuidance: [1, 3, 15, 30],
        lobbyingMax: 15
    },
    robotics: {
        rdMin: 10,
        rdGuidance: [4, 10, 35, 60],
        marketingGuidance: [1, 5, 20, 45],
        manufacturingMin: 5,
        manufacturingGuidance: [8, 15, 40, 65],
        engineeringGuidance: [8, 15, 35, 58],
        lobbyingMax: 10
    },
    biotech: {
        rdMin: 20,
        rdGuidance: [18, 25, 50, 75],
        marketingGuidance: [1, 5, 20, 45],
        manufacturingMin: 3,
        manufacturingGuidance: [1, 5, 20, 40],
        engineeringGuidance: [1, 5, 20, 40],
        lobbyingMax: 15
    },
    energy: {
        rdMin: 5,
        rdGuidance: [4, 10, 30, 55],
        marketingGuidance: [1, 5, 15, 40],
        manufacturingMin: 5,
        manufacturingGuidance: [4, 10, 35, 60],
        engineeringGuidance: [4, 10, 30, 55],
        lobbyingMax: 15
    },
    finance: {
        rdMin: 5,
        rdGuidance: [2, 5, 20, 45],
        marketingGuidance: [4, 10, 30, 55],
        manufacturingGuidance: [0, 1, 10, 30],
        engineeringGuidance: [4, 10, 30, 55],
        lobbyingMax: 20
    },
    semiconductors: {
        rdMin: 15,
        rdGuidance: [12, 20, 40, 65],
        marketingGuidance: [1, 5, 20, 45],
        manufacturingMin: 10,
        manufacturingGuidance: [12, 20, 45, 70],
        engineeringGuidance: [8, 15, 35, 58],
        lobbyingMax: 10,
        manufacturingAdequatePercent: 8,
        engineeringAdequatePercent: 10
    },
    consumer_tech: {
        rdMin: 5,
        rdGuidance: [4, 10, 30, 55],
        marketingMin: 10,
        marketingGuidance: [8, 15, 40, 65],
        manufacturingGuidance: [2, 5, 25, 50],
        engineeringGuidance: [1, 5, 25, 50],
        lobbyingMax: 15
    },
    defense: {
        rdMin: 10,
        rdGuidance: [4, 10, 30, 55],
        marketingGuidance: [0, 1, 10, 30],
        manufacturingMin: 5,
        manufacturingGuidance: [8, 15, 40, 65],
        engineeringGuidance: [8, 15, 35, 58],
        lobbyingMax: 20,
        marketingOutlierBelow: 1
    }
};

function applyReservePenalty(reservePercent: number): number {
    if (reservePercent < 5) return 0.03;
    return 0;
}

function applyMinimumPenalties(
    budget: { rdPercent: number; marketingPercent: number; manufacturingPercent: number; engineeringPercent: number },
    prefs: IndustryBudgetPreference
): number {
    let penalty = 0;
    if (prefs.rdMin !== undefined && budget.rdPercent < prefs.rdMin) {
        penalty += ((prefs.rdMin - budget.rdPercent) / 100) * 0.4;
    }
    if (prefs.marketingMin !== undefined && budget.marketingPercent < prefs.marketingMin) {
        penalty += ((prefs.marketingMin - budget.marketingPercent) / 100) * 0.35;
    }
    if (prefs.manufacturingMin !== undefined && budget.manufacturingPercent < prefs.manufacturingMin) {
        penalty += ((prefs.manufacturingMin - budget.manufacturingPercent) / 100) * 0.3;
    }
    if (prefs.engineeringMin !== undefined && budget.engineeringPercent < prefs.engineeringMin) {
        penalty += ((prefs.engineeringMin - budget.engineeringPercent) / 100) * 0.3;
    }
    return penalty;
}

function applyLobbyingPenalty(lobbyingPercent: number, prefs: IndustryBudgetPreference): number {
    const max = prefs.lobbyingMax ?? 25;
    if (lobbyingPercent <= max) return 0;
    return ((lobbyingPercent - max) / 100) * 0.3;
}

function applyBalancePenalty(budget: {
    rdPercent: number;
    marketingPercent: number;
    manufacturingPercent: number;
    engineeringPercent: number;
    lobbyingPercent: number;
}): number {
    const maxDiscretionary = Math.max(
        budget.rdPercent,
        budget.marketingPercent,
        budget.manufacturingPercent,
        budget.engineeringPercent,
        budget.lobbyingPercent
    );
    if (maxDiscretionary <= 70) return 0;
    return ((maxDiscretionary - 70) / 100) * 0.44;
}

const SEVERE_PENALTY_PER_PERCENT_BELOW = 0.09;
const BONUS_THRESHOLD_BOOST = 0.04;

function applyGuidancePenalties(
    budget: { rdPercent: number; marketingPercent: number; manufacturingPercent: number; engineeringPercent: number },
    prefs: IndustryBudgetPreference
): number {
    let penalty = 0;
    const apply = (value: number, g: BudgetGuidance | undefined) => {
        if (!g || value >= g[0]) return;
        penalty += ((g[0] - value) / 100) * SEVERE_PENALTY_PER_PERCENT_BELOW;
    };
    apply(budget.rdPercent, prefs.rdGuidance);
    apply(budget.marketingPercent, prefs.marketingGuidance);
    apply(budget.manufacturingPercent, prefs.manufacturingGuidance);
    apply(budget.engineeringPercent, prefs.engineeringGuidance);
    return penalty;
}

function guidanceRangeBonus(value: number, g: BudgetGuidance, maxBonus: number): number {
    const [, minAdvisable, optimal, bonusThreshold] = g;
    if (value >= bonusThreshold) {
        return BONUS_THRESHOLD_BOOST;
    }
    if (value >= minAdvisable && value <= optimal) {
        const center = (minAdvisable + optimal) / 2;
        const distance = Math.abs(value - center);
        const maxDistance = (optimal - minAdvisable) / 2;
        return (1 - distance / maxDistance) * maxBonus;
    }
    if (value > optimal) {
        return -((value - optimal) / 100) * 0.015;
    }
    return 0;
}

function applyGuidanceBonuses(
    budget: { rdPercent: number; marketingPercent: number; manufacturingPercent: number; engineeringPercent: number },
    prefs: IndustryBudgetPreference
): number {
    let bonus = 0;
    if (prefs.rdGuidance) {
        bonus += guidanceRangeBonus(budget.rdPercent, prefs.rdGuidance, 0.08);
    }
    if (prefs.marketingGuidance) {
        bonus += guidanceRangeBonus(budget.marketingPercent, prefs.marketingGuidance, 0.06);
    }
    if (prefs.manufacturingGuidance) {
        bonus += guidanceRangeBonus(budget.manufacturingPercent, prefs.manufacturingGuidance, 0.06);
    }
    if (prefs.engineeringGuidance) {
        bonus += guidanceRangeBonus(budget.engineeringPercent, prefs.engineeringGuidance, 0.05);
    }
    return bonus;
}

const DEFAULT_EFFICIENCY_FLOOR = 0.25;

export function calculateBudgetAllocationEfficiency(
    budget: {
        rdPercent: number;
        marketingPercent: number;
        manufacturingPercent: number;
        engineeringPercent: number;
        lobbyingPercent?: number;
    },
    industry: Industry,
    options?: { efficiencyFloor?: number }
): number {
    const prefs = INDUSTRY_BUDGET_PREFERENCES[industry];
    const lobbyingPercent = budget.lobbyingPercent ?? 0;
    let efficiency = 1.0;
    efficiency -= applyReservePenalty(
        getReservePercent({
            ...budget,
            lobbyingPercent: budget.lobbyingPercent ?? 0
        })
    );
    efficiency -= applyMinimumPenalties(budget, prefs);
    efficiency -= applyGuidancePenalties(budget, prefs);
    efficiency -= applyLobbyingPenalty(lobbyingPercent, prefs);
    efficiency -= applyBalancePenalty({ ...budget, lobbyingPercent });
    efficiency += applyGuidanceBonuses(budget, prefs);
    const floor = options?.efficiencyFloor ?? DEFAULT_EFFICIENCY_FLOOR;
    return Math.max(floor, Math.min(1.3, efficiency));
}
