import type { Company, MacroState } from '$lib/game/types';
import {
    DAYS_PER_WEEK,
    HUMAN_INFRASTRUCTURE_PERCENT,
    AI_EQUIVALENT_WEIGHTS,
    MAX_DISCRETIONARY_AS_MULTIPLE_OF_PERSON_COST,
    DISCRETIONARY_CAP_YEARS,
    DISCRETIONARY_CAP_MIN_HEADCOUNT,
    MIN_RESTART_CASH,
    MIN_RESTART_WEEKLY_BUDGET
} from '$lib/game/constants/gameConstants';

function calculateAIEquivalent(company: Company): number {
    return (
        company.aiEmployees.assistants * AI_EQUIVALENT_WEIGHTS.assistants +
        company.aiEmployees.workers * AI_EQUIVALENT_WEIGHTS.workers +
        company.aiEmployees.managers * AI_EQUIVALENT_WEIGHTS.managers +
        company.aiEmployees.executives * AI_EQUIVALENT_WEIGHTS.executives
    );
}

function calculateTotalHeadcount(company: Company): number {
    return company.humanEmployees + calculateAIEquivalent(company);
}

export function calculateWeeklyFixedCosts(company: Company): number {
    const dailyFixedCosts =
        company.dailyCosts.payroll +
        company.dailyCosts.infrastructure +
        company.dailyCosts.debtService +
        (company.dailyCosts.aiServices * 30) / 7;

    return dailyFixedCosts * DAYS_PER_WEEK;
}

function applyEarlyGameDiscretionaryCap(
    discretionary: number,
    company: Company,
    macro?: MacroState
): number {
    if (macro == null) {
        return discretionary;
    }

    if (macro.yearsElapsed >= DISCRETIONARY_CAP_YEARS) {
        return discretionary;
    }

    const totalHeadcount = calculateTotalHeadcount(company);
    if (totalHeadcount < DISCRETIONARY_CAP_MIN_HEADCOUNT) {
        return discretionary;
    }

    const weeklyPersonCost =
        company.dailyCosts.payroll * (1 + HUMAN_INFRASTRUCTURE_PERCENT) * DAYS_PER_WEEK;
    const cap = weeklyPersonCost * MAX_DISCRETIONARY_AS_MULTIPLE_OF_PERSON_COST;
    return Math.min(discretionary, cap);
}

function applyRestartMinimum(discretionary: number, company: Company): number {
    const totalHeadcount = calculateTotalHeadcount(company);
    if (totalHeadcount !== 0) {
        return discretionary;
    }

    if (company.cash < MIN_RESTART_CASH) {
        return discretionary;
    }

    return Math.max(discretionary, MIN_RESTART_WEEKLY_BUDGET);
}

function calculateDiscretionaryFromWeeklyRevenue(
    weeklyRevenue: number,
    company: Company,
    macro?: MacroState
): number {
    const baseDiscretionary = Math.max(0, weeklyRevenue - calculateWeeklyFixedCosts(company));
    const cappedDiscretionary = applyEarlyGameDiscretionaryCap(baseDiscretionary, company, macro);
    return applyRestartMinimum(cappedDiscretionary, company);
}

export function calculateDiscretionaryBudget(company: Company, macro?: MacroState): number {
    const weeklyRevenue = company.weeklyRevenue || company.dailyRevenue * DAYS_PER_WEEK;
    return calculateDiscretionaryFromWeeklyRevenue(weeklyRevenue, company, macro);
}

export function calculateSmoothedWeeklyDiscretionary(
    company: Company,
    macro?: MacroState
): number {
    const weeklyRevenue =
        company.trailingAnnualRevenue > 0
            ? company.trailingAnnualRevenue / 52
            : company.dailyRevenue * DAYS_PER_WEEK;

    return calculateDiscretionaryFromWeeklyRevenue(weeklyRevenue, company, macro);
}
