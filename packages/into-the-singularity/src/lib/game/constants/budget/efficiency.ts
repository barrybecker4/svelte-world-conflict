import type { Industry } from '$lib/game/types';
import { getReservePercent } from '$lib/game/types';
import {
    INDUSTRY_BUDGET_PREFERENCES,
    type BudgetGuidance,
    type BudgetPercentages,
    type IndustryBudgetPreference
} from './preferences';

const SEVERE_PENALTY_PER_PERCENT_BELOW = 0.09;
const BONUS_THRESHOLD_BOOST = 0.04;
const DEFAULT_EFFICIENCY_FLOOR = 0.25;
const MAX_EFFICIENCY = 1.3;

type BudgetCategory = keyof BudgetPercentages;

type CategoryPenalty = {
    minimum: keyof Pick<
        IndustryBudgetPreference,
        'rdMin' | 'marketingMin' | 'manufacturingMin' | 'engineeringMin'
    >;
    weight: number;
    value: BudgetCategory;
};

type CategoryGuidance = {
    guidance: keyof Pick<
        IndustryBudgetPreference,
        'rdGuidance' | 'marketingGuidance' | 'manufacturingGuidance' | 'engineeringGuidance'
    >;
    maxBonus: number;
    value: BudgetCategory;
};

const CATEGORY_MINIMUMS: CategoryPenalty[] = [
    { minimum: 'rdMin', weight: 0.4, value: 'rdPercent' },
    { minimum: 'marketingMin', weight: 0.35, value: 'marketingPercent' },
    { minimum: 'manufacturingMin', weight: 0.3, value: 'manufacturingPercent' },
    { minimum: 'engineeringMin', weight: 0.3, value: 'engineeringPercent' }
];

const CATEGORY_GUIDANCE: CategoryGuidance[] = [
    { guidance: 'rdGuidance', maxBonus: 0.08, value: 'rdPercent' },
    { guidance: 'marketingGuidance', maxBonus: 0.06, value: 'marketingPercent' },
    { guidance: 'manufacturingGuidance', maxBonus: 0.06, value: 'manufacturingPercent' },
    { guidance: 'engineeringGuidance', maxBonus: 0.05, value: 'engineeringPercent' }
];

function clampEfficiency(value: number, floor: number): number {
    return Math.max(floor, Math.min(MAX_EFFICIENCY, value));
}

function getReservePenalty(reservePercent: number): number {
    if (reservePercent < 5) {
        return 0.03;
    }

    return 0;
}

function getMinimumPenalty(
    currentValue: number,
    minimumValue: number | undefined,
    weight: number
): number {
    if (minimumValue == null || currentValue >= minimumValue) {
        return 0;
    }

    return ((minimumValue - currentValue) / 100) * weight;
}

function getGuidancePenalty(value: number, guidance: BudgetGuidance | undefined): number {
    if (guidance == null || value >= guidance[0]) {
        return 0;
    }

    return ((guidance[0] - value) / 100) * SEVERE_PENALTY_PER_PERCENT_BELOW;
}

function getGuidanceBonus(value: number, guidance: BudgetGuidance, maxBonus: number): number {
    const [, minimumAdvisable, optimal, bonusThreshold] = guidance;
    if (value >= bonusThreshold) {
        return BONUS_THRESHOLD_BOOST;
    }

    if (value > optimal) {
        return -((value - optimal) / 100) * 0.015;
    }

    if (value < minimumAdvisable) {
        return 0;
    }

    const center = (minimumAdvisable + optimal) / 2;
    const distance = Math.abs(value - center);
    const maxDistance = (optimal - minimumAdvisable) / 2;
    return (1 - distance / maxDistance) * maxBonus;
}

function getMinimumPenalties(
    budget: BudgetPercentages,
    preferences: IndustryBudgetPreference
): number {
    return CATEGORY_MINIMUMS.reduce((total, category) => {
        const penalty = getMinimumPenalty(
            budget[category.value],
            preferences[category.minimum],
            category.weight
        );
        return total + penalty;
    }, 0);
}

function getGuidancePenalties(
    budget: BudgetPercentages,
    preferences: IndustryBudgetPreference
): number {
    return CATEGORY_GUIDANCE.reduce((total, category) => {
        const penalty = getGuidancePenalty(budget[category.value], preferences[category.guidance]);
        return total + penalty;
    }, 0);
}

function getBalancePenalty(budget: BudgetPercentages): number {
    const highestDiscretionaryPercent = Math.max(
        budget.rdPercent,
        budget.marketingPercent,
        budget.manufacturingPercent,
        budget.engineeringPercent
    );
    if (highestDiscretionaryPercent <= 70) {
        return 0;
    }

    return ((highestDiscretionaryPercent - 70) / 100) * 0.44;
}

function getGuidanceBonuses(
    budget: BudgetPercentages,
    preferences: IndustryBudgetPreference
): number {
    return CATEGORY_GUIDANCE.reduce((total, category) => {
        const guidance = preferences[category.guidance];
        if (guidance == null) {
            return total;
        }

        return total + getGuidanceBonus(budget[category.value], guidance, category.maxBonus);
    }, 0);
}

export function calculateBudgetAllocationEfficiency(
    budget: BudgetPercentages,
    industry: Industry,
    options?: { efficiencyFloor?: number }
): number {
    const preferences = INDUSTRY_BUDGET_PREFERENCES[industry];
    const floor = options?.efficiencyFloor ?? DEFAULT_EFFICIENCY_FLOOR;
    const reservePenalty = getReservePenalty(getReservePercent(budget));
    const minimumPenalties = getMinimumPenalties(budget, preferences);
    const guidancePenalties = getGuidancePenalties(budget, preferences);
    const balancePenalty = getBalancePenalty(budget);
    const guidanceBonuses = getGuidanceBonuses(budget, preferences);
    const efficiency = 1 - reservePenalty - minimumPenalties - guidancePenalties - balancePenalty + guidanceBonuses;
    return clampEfficiency(efficiency, floor);
}
