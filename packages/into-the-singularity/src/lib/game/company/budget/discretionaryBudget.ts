import type { Company, MacroState } from '#lib/game/types.js';
import {
    DAYS_PER_WEEK,
    HUMAN_INFRASTRUCTURE_PERCENT,
    MAX_DISCRETIONARY_AS_MULTIPLE_OF_PERSON_COST,
    DISCRETIONARY_CAP_YEARS,
    DISCRETIONARY_CAP_MIN_HEADCOUNT,
    MIN_RESTART_CASH,
    MIN_RESTART_WEEKLY_BUDGET
} from '#lib/game/constants/gameConstants.js';
import { calculateTotalHeadcount } from '#lib/game/company/workforce/headcount.js';
import { computeRealizedWeeklyNetIncome, getCashStressLevel } from '#lib/game/ai/shared/cashStress.js';

export function calculateWeeklyFixedCosts(company: Company): number {
    const dailyFixedCosts =
        company.dailyCosts.payroll +
        company.dailyCosts.infrastructure +
        company.dailyCosts.debtService +
        (company.dailyCosts.aiServices * 30) / 7;

    return dailyFixedCosts * DAYS_PER_WEEK;
}

function applyEarlyGameDiscretionaryCap(discretionary: number, company: Company, macro?: MacroState): number {
    const yearsElapsed = macro?.yearsElapsed ?? 0;

    if (yearsElapsed >= DISCRETIONARY_CAP_YEARS) {
        return discretionary;
    }

    const totalHeadcount = calculateTotalHeadcount(company);
    if (totalHeadcount < DISCRETIONARY_CAP_MIN_HEADCOUNT) {
        return discretionary;
    }

    const weeklyPersonCost = company.dailyCosts.payroll * (1 + HUMAN_INFRASTRUCTURE_PERCENT) * DAYS_PER_WEEK;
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

/**
 * When cash-stressed, discretionary spending cannot exceed what the company is actually
 * earning after fixed costs. Mild keeps 75% of realized net income; severe keeps 100%;
 * critical stops all discretionary spend. The standard caps still apply on top.
 */
function applyCashStressCap(discretionary: number, company: Company, macro?: MacroState): number {
    const level = getCashStressLevel(company, macro);
    if (level === 'none') return discretionary;
    const realized = computeRealizedWeeklyNetIncome(company);
    const factor = level === 'mild' ? 0.75 : level === 'severe' ? 1.0 : 0.0;
    return Math.max(0, Math.min(discretionary, realized * factor));
}

function sanitizeDiscretionary(value: number): number {
    return Number.isFinite(value) ? Math.max(0, value) : 0;
}

function calculateDiscretionaryFromWeeklyRevenue(weeklyRevenue: number, company: Company, macro?: MacroState): number {
    const weekly = Number.isFinite(weeklyRevenue) ? weeklyRevenue : 0;
    const baseDiscretionary = Math.max(0, weekly - calculateWeeklyFixedCosts(company));
    const cappedDiscretionary = applyEarlyGameDiscretionaryCap(baseDiscretionary, company, macro);
    const stressCapped = applyCashStressCap(cappedDiscretionary, company, macro);
    return sanitizeDiscretionary(applyRestartMinimum(stressCapped, company));
}

export function calculateDiscretionaryBudget(company: Company, macro?: MacroState): number {
    const weeklyRevenue = company.weeklyRevenue || company.dailyRevenue * DAYS_PER_WEEK;
    return calculateDiscretionaryFromWeeklyRevenue(weeklyRevenue, company, macro);
}

export function calculateSmoothedWeeklyDiscretionary(company: Company, macro?: MacroState): number {
    const weeklyRevenue =
        company.trailingAnnualRevenue > 0 ? company.trailingAnnualRevenue / 52 : company.dailyRevenue * DAYS_PER_WEEK;

    return calculateDiscretionaryFromWeeklyRevenue(weeklyRevenue, company, macro);
}
