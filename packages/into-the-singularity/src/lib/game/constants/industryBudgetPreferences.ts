// Industry-specific budget allocation preferences for efficiency calculation

import type { Industry } from '../types';

export interface IndustryBudgetPreference {
    rdMin?: number;
    rdOptimal?: [number, number];
    marketingMin?: number;
    marketingOptimal?: [number, number];
    manufacturingMin?: number;
    manufacturingOptimal?: [number, number];
    engineeringMin?: number;
    engineeringOptimal?: [number, number];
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

const DEFAULT_MARKETING_OUTLIER_BELOW = 2;
const DEFAULT_ENG_MFG_OUTLIER_BELOW = 4;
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

export function getManufacturingEfficiencyMultiplier(industry: Industry, manufacturingPercent: number): number {
    const prefs = INDUSTRY_BUDGET_PREFERENCES[industry];
    const adequate = getManufacturingAdequatePercent(prefs);
    if (manufacturingPercent < adequate) {
        return 0.3 + (manufacturingPercent / adequate) * 0.6;
    }
    return 0.9 + ((manufacturingPercent - adequate) / (100 - adequate)) * 0.2;
}

export function getEngineeringEfficiencyMultiplier(industry: Industry, engineeringPercent: number): number {
    const prefs = INDUSTRY_BUDGET_PREFERENCES[industry];
    const adequate = getEngineeringAdequatePercent(prefs);
    if (engineeringPercent < adequate) {
        return 0.4 + (engineeringPercent / adequate) * 0.5;
    }
    return 0.9 + ((engineeringPercent - adequate) / (100 - adequate)) * 0.15;
}

export const INDUSTRY_BUDGET_PREFERENCES: Record<Industry, IndustryBudgetPreference> = {
    ai_ml: {
        rdMin: 10,
        rdOptimal: [15, 40],
        marketingOptimal: [5, 25],
        engineeringOptimal: [10, 30],
        manufacturingOptimal: [0, 15],
        lobbyingMax: 15
    },
    robotics: {
        rdMin: 10,
        rdOptimal: [10, 35],
        marketingOptimal: [5, 20],
        manufacturingMin: 5,
        manufacturingOptimal: [15, 40],
        engineeringOptimal: [15, 35],
        lobbyingMax: 10
    },
    biotech: {
        rdMin: 20,
        rdOptimal: [25, 50],
        marketingOptimal: [5, 20],
        manufacturingMin: 3,
        manufacturingOptimal: [5, 20],
        engineeringOptimal: [5, 20],
        lobbyingMax: 15
    },
    energy: {
        rdMin: 5,
        rdOptimal: [10, 30],
        marketingOptimal: [5, 15],
        manufacturingMin: 5,
        manufacturingOptimal: [10, 35],
        engineeringOptimal: [10, 30],
        lobbyingMax: 15
    },
    finance: {
        rdMin: 5,
        rdOptimal: [5, 20],
        marketingOptimal: [10, 30],
        manufacturingOptimal: [0, 10],
        engineeringOptimal: [10, 30],
        lobbyingMax: 20
    },
    semiconductors: {
        rdMin: 15,
        rdOptimal: [20, 40],
        marketingOptimal: [5, 20],
        manufacturingMin: 10,
        manufacturingOptimal: [20, 45],
        engineeringOptimal: [15, 35],
        lobbyingMax: 10,
        manufacturingAdequatePercent: 8,
        engineeringAdequatePercent: 10
    },
    consumer_tech: {
        rdMin: 5,
        rdOptimal: [10, 30],
        marketingMin: 10,
        marketingOptimal: [15, 40],
        manufacturingOptimal: [5, 25],
        engineeringOptimal: [5, 25],
        lobbyingMax: 15
    },
    defense: {
        rdMin: 10,
        rdOptimal: [10, 30],
        marketingOptimal: [0, 10],
        manufacturingMin: 5,
        manufacturingOptimal: [15, 40],
        engineeringOptimal: [15, 35],
        lobbyingMax: 20,
        marketingOutlierBelow: 1
    }
};

function applyReservePenalty(reservePercent: number): number {
    if (reservePercent > 70) return 0.1 + ((reservePercent - 70) / 100) * 0.15;
    if (reservePercent > 50) return 0.05 + ((reservePercent - 50) / 20) * 0.05;
    if (reservePercent > 30) return ((reservePercent - 30) / 20) * 0.05;
    if (reservePercent < 5) return 0.03;
    return 0;
}

function applyMinimumPenalties(
    budget: { rdPercent: number; marketingPercent: number; manufacturingPercent: number; engineeringPercent: number },
    prefs: IndustryBudgetPreference
): number {
    let penalty = 0;
    if (prefs.rdMin !== undefined && budget.rdPercent < prefs.rdMin) {
        penalty += ((prefs.rdMin - budget.rdPercent) / 100) * 0.25;
    }
    if (prefs.marketingMin !== undefined && budget.marketingPercent < prefs.marketingMin) {
        penalty += ((prefs.marketingMin - budget.marketingPercent) / 100) * 0.2;
    }
    if (prefs.manufacturingMin !== undefined && budget.manufacturingPercent < prefs.manufacturingMin) {
        penalty += ((prefs.manufacturingMin - budget.manufacturingPercent) / 100) * 0.2;
    }
    if (prefs.engineeringMin !== undefined && budget.engineeringPercent < prefs.engineeringMin) {
        penalty += ((prefs.engineeringMin - budget.engineeringPercent) / 100) * 0.15;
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
    return ((maxDiscretionary - 70) / 100) * 0.35;
}

function optimalRangeBonus(value: number, opt: [number, number], maxBonus: number): number {
    const [min, max] = opt;
    if (value >= min && value <= max) {
        const center = (min + max) / 2;
        const distance = Math.abs(value - center);
        const maxDistance = (max - min) / 2;
        return (1 - distance / maxDistance) * maxBonus;
    }
    if (value > max) {
        return -((value - max) / 100) * 0.015;
    }
    return 0;
}

function applyOptimalRangeBonuses(
    budget: { rdPercent: number; marketingPercent: number; manufacturingPercent: number; engineeringPercent: number },
    prefs: IndustryBudgetPreference
): number {
    let bonus = 0;
    if (prefs.rdOptimal) {
        bonus += optimalRangeBonus(budget.rdPercent, prefs.rdOptimal, 0.06);
    }
    if (prefs.marketingOptimal) {
        const [min, max] = prefs.marketingOptimal;
        if (budget.marketingPercent >= min && budget.marketingPercent <= max) {
            const center = (min + max) / 2;
            const distance = Math.abs(budget.marketingPercent - center);
            const maxDistance = (max - min) / 2;
            bonus += (1 - distance / maxDistance) * 0.05;
        } else if (budget.marketingPercent > max) {
            bonus -= ((budget.marketingPercent - max) / 100) * 0.015;
        }
    }
    if (prefs.manufacturingOptimal) {
        const [min, max] = prefs.manufacturingOptimal;
        if (budget.manufacturingPercent >= min && budget.manufacturingPercent <= max) {
            const center = (min + max) / 2;
            const distance = Math.abs(budget.manufacturingPercent - center);
            const maxDistance = (max - min) / 2;
            bonus += (1 - distance / maxDistance) * 0.04;
        } else if (budget.manufacturingPercent > max && max < 45) {
            bonus -= ((budget.manufacturingPercent - max) / 100) * 0.015;
        }
    }
    if (prefs.engineeringOptimal) {
        bonus += optimalRangeBonus(budget.engineeringPercent, prefs.engineeringOptimal, 0.04);
    }
    return bonus;
}

export function calculateBudgetAllocationEfficiency(
    budget: {
        rdPercent: number;
        marketingPercent: number;
        manufacturingPercent: number;
        engineeringPercent: number;
        reservePercent: number;
        lobbyingPercent?: number;
    },
    industry: Industry
): number {
    const prefs = INDUSTRY_BUDGET_PREFERENCES[industry];
    const lobbyingPercent = budget.lobbyingPercent ?? 0;
    let efficiency = 1.0;
    efficiency -= applyReservePenalty(budget.reservePercent);
    efficiency -= applyMinimumPenalties(budget, prefs);
    efficiency -= applyLobbyingPenalty(lobbyingPercent, prefs);
    efficiency -= applyBalancePenalty({ ...budget, lobbyingPercent });
    efficiency += applyOptimalRangeBonuses(budget, prefs);
    return Math.max(0.7, Math.min(1.3, efficiency));
}
