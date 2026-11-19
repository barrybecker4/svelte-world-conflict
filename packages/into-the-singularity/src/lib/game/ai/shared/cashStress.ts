import type { Company, MacroState } from '#lib/game/types.js';
import { DAYS_PER_WEEK } from '#lib/game/constants/gameConstants.js';

export type CashStressLevel = 'none' | 'mild' | 'severe' | 'critical';

/**
 * Weekly fixed operating costs (payroll, infrastructure, debt service, AI services).
 * Duplicated from `calculateWeeklyFixedCosts` in discretionaryBudget to keep this module
 * free of a cycle: discretionaryBudget needs to import from cashStress.
 */
function weeklyFixedCosts(company: Company): number {
    const costs = company.dailyCosts;
    const dailyFixed =
        (costs?.payroll ?? 0) +
        (costs?.infrastructure ?? 0) +
        (costs?.debtService ?? 0) +
        ((costs?.aiServices ?? 0) * 30) / 7;
    return dailyFixed * DAYS_PER_WEEK;
}

/**
 * Realized weekly net income after fixed operating costs, ignoring discretionary spend.
 * Used as a hard cap on discretionary budget when a company is in cash distress so that
 * spending cannot exceed what the company is actually earning.
 */
export function computeRealizedWeeklyNetIncome(company: Company): number {
    const dailyRevenue = company.dailyRevenue ?? 0;
    const costs = company.dailyCosts;
    const dailyFixed =
        (costs?.payroll ?? 0) +
        (costs?.aiServices ?? 0) +
        (costs?.infrastructure ?? 0) +
        (costs?.debtService ?? 0) +
        (costs?.taxes ?? 0);
    const dailyNet = dailyRevenue - dailyFixed;
    return Math.max(0, dailyNet * DAYS_PER_WEEK);
}

/**
 * Cash runway in weeks based on fixed operating costs only. Returns Infinity when fixed
 * costs are ~0 so a company with no cost base never trips stress.
 */
export function getWeeksOfRunway(company: Company): number {
    const weeklyFixed = weeklyFixedCosts(company);
    if (weeklyFixed <= 0) return Number.POSITIVE_INFINITY;
    if (company.cash <= 0) return 0;
    return company.cash / weeklyFixed;
}

/**
 * Classify a company's cash stress. Higher levels produce more aggressive defensive
 * behavior in budget and workforce passes (zero AI payroll, min R&D/marketing,
 * bypass early-game layoff cap, etc.).
 */
export function getCashStressLevel(company: Company, _macro?: MacroState): CashStressLevel {
    const runway = getWeeksOfRunway(company);
    const profitMargin = company.profitMargin ?? 0;

    if (company.cash < 0 || runway < 4) return 'critical';
    if (profitMargin < 0 && runway < 12) return 'severe';
    if (profitMargin < -0.02 || runway < 26) return 'mild';
    return 'none';
}
