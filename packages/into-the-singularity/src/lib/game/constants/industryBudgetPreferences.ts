// Industry-specific budget allocation preferences for efficiency calculation

import type { Industry } from '../types';

export interface IndustryBudgetPreference {
    rdMin?: number;
    rdOptimal?: [number, number];
    marketingMin?: number;
    marketingOptimal?: [number, number];
    manufacturingOptimal?: [number, number];
    engineeringOptimal?: [number, number];
}

export const INDUSTRY_BUDGET_PREFERENCES: Record<Industry, IndustryBudgetPreference> = {
    ai_ml: {
        rdMin: 10,
        rdOptimal: [15, 40],
        marketingOptimal: [5, 25],
        engineeringOptimal: [10, 30],
        manufacturingOptimal: [0, 15],
    },
    robotics: {
        rdMin: 10,
        rdOptimal: [10, 35],
        marketingOptimal: [5, 20],
        manufacturingOptimal: [15, 40],
        engineeringOptimal: [15, 35],
    },
    biotech: {
        rdMin: 20,
        rdOptimal: [25, 50],
        marketingOptimal: [5, 20],
        manufacturingOptimal: [5, 20],
        engineeringOptimal: [5, 20],
    },
    energy: {
        rdMin: 5,
        rdOptimal: [10, 30],
        marketingOptimal: [5, 15],
        manufacturingOptimal: [10, 35],
        engineeringOptimal: [10, 30],
    },
    finance: {
        rdMin: 5,
        rdOptimal: [5, 20],
        marketingOptimal: [10, 30],
        manufacturingOptimal: [0, 10],
        engineeringOptimal: [10, 30],
    },
    semiconductors: {
        rdMin: 15,
        rdOptimal: [20, 40],
        marketingOptimal: [5, 20],
        manufacturingOptimal: [20, 45],
        engineeringOptimal: [15, 35],
    },
    consumer_tech: {
        rdMin: 5,
        rdOptimal: [10, 30],
        marketingMin: 10,
        marketingOptimal: [15, 40],
        manufacturingOptimal: [5, 25],
        engineeringOptimal: [5, 25],
    },
    defense: {
        rdMin: 10,
        rdOptimal: [10, 30],
        marketingOptimal: [0, 10],
        manufacturingOptimal: [15, 40],
        engineeringOptimal: [15, 35],
    },
};

function applyReservePenalty(reservePercent: number): number {
    if (reservePercent <= 30) return 0;
    return ((reservePercent - 30) / 100) * 0.01;
}

function applyMinimumPenalties(
    budget: { rdPercent: number; marketingPercent: number },
    prefs: IndustryBudgetPreference
): number {
    let penalty = 0;
    if (prefs.rdMin && budget.rdPercent < prefs.rdMin) {
        penalty += ((prefs.rdMin - budget.rdPercent) / 100) * 0.02;
    }
    if (prefs.marketingMin && budget.marketingPercent < prefs.marketingMin) {
        penalty += ((prefs.marketingMin - budget.marketingPercent) / 100) * 0.015;
    }
    return penalty;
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
        return -((value - max) / 100) * 0.005;
    }
    return 0;
}

function applyOptimalRangeBonuses(
    budget: { rdPercent: number; marketingPercent: number; manufacturingPercent: number; engineeringPercent: number },
    prefs: IndustryBudgetPreference
): number {
    let bonus = 0;
    if (prefs.rdOptimal) {
        bonus += optimalRangeBonus(budget.rdPercent, prefs.rdOptimal, 0.05);
    }
    if (prefs.marketingOptimal) {
        const [min, max] = prefs.marketingOptimal;
        if (budget.marketingPercent >= min && budget.marketingPercent <= max) {
            const center = (min + max) / 2;
            const distance = Math.abs(budget.marketingPercent - center);
            const maxDistance = (max - min) / 2;
            bonus += (1 - distance / maxDistance) * 0.04;
        }
    }
    if (prefs.manufacturingOptimal) {
        const [min, max] = prefs.manufacturingOptimal;
        if (budget.manufacturingPercent >= min && budget.manufacturingPercent <= max) {
            const center = (min + max) / 2;
            const distance = Math.abs(budget.manufacturingPercent - center);
            const maxDistance = (max - min) / 2;
            bonus += (1 - distance / maxDistance) * 0.03;
        } else if (budget.manufacturingPercent > max && max < 20) {
            bonus -= ((budget.manufacturingPercent - max) / 100) * 0.01;
        }
    }
    if (prefs.engineeringOptimal) {
        const [min, max] = prefs.engineeringOptimal;
        if (budget.engineeringPercent >= min && budget.engineeringPercent <= max) {
            const center = (min + max) / 2;
            const distance = Math.abs(budget.engineeringPercent - center);
            const maxDistance = (max - min) / 2;
            bonus += (1 - distance / maxDistance) * 0.03;
        }
    }
    return bonus;
}

export function calculateBudgetAllocationEfficiency(
    budget: { rdPercent: number; marketingPercent: number; manufacturingPercent: number; engineeringPercent: number; reservePercent: number },
    industry: Industry
): number {
    const prefs = INDUSTRY_BUDGET_PREFERENCES[industry];
    let efficiency = 1.0;
    efficiency -= applyReservePenalty(budget.reservePercent);
    efficiency -= applyMinimumPenalties(budget, prefs);
    efficiency += applyOptimalRangeBonuses(budget, prefs);
    return Math.max(0.7, Math.min(1.3, efficiency));
}
