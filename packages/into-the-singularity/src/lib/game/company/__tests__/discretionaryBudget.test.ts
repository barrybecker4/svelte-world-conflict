import { describe, expect, it } from 'vitest';
import {
    calculateDiscretionaryBudget,
    calculateSmoothedWeeklyDiscretionary,
    calculateWeeklyFixedCosts
} from '$lib/game/company/budget/discretionaryBudget';
import { makeCompany, makeDailyCosts, makeMacro } from '$lib/game/company/testUtils/factories';

describe('discretionaryBudget helpers', () => {
    it('calculates weekly fixed costs from daily company costs', () => {
        const company = makeCompany({
            dailyCosts: makeDailyCosts({
                payroll: 100,
                infrastructure: 20,
                debtService: 10,
                aiServices: 7
            })
        });

        const weeklyFixedCosts = calculateWeeklyFixedCosts(company);
        expect(weeklyFixedCosts).toBe((100 + 20 + 10 + (7 * 30) / 7) * 7);
    });

    it('applies the same cap policy to raw and smoothed discretionary budgets', () => {
        const company = makeCompany({
            humanEmployees: 100,
            weeklyRevenue: 1_000_000,
            trailingAnnualRevenue: 52_000_000,
            dailyRevenue: 100_000,
            dailyCosts: makeDailyCosts({
                payroll: 2_000,
                infrastructure: 500,
                debtService: 100,
                aiServices: 0
            })
        });
        const macro = makeMacro({ yearsElapsed: 1 });

        expect(calculateDiscretionaryBudget(company, macro)).toBe(calculateSmoothedWeeklyDiscretionary(company, macro));
    });

    it('gives restart minimum only to companies with no staff and enough cash', () => {
        const company = makeCompany({
            humanEmployees: 0,
            aiEmployees: { assistants: 0, workers: 0, managers: 0, executives: 0 },
            cash: 1_000_000,
            weeklyRevenue: 0,
            trailingAnnualRevenue: 0,
            dailyRevenue: 0
        });

        expect(calculateDiscretionaryBudget(company)).toBeGreaterThan(0);
        expect(calculateSmoothedWeeklyDiscretionary(company)).toBeGreaterThan(0);
    });

    it('applies early-game discretionary cap when macro is missing (treats years as 0)', () => {
        const company = makeCompany({
            humanEmployees: 700,
            trailingAnnualRevenue: 52_000_000,
            dailyRevenue: 200_000,
            dailyCosts: makeDailyCosts({
                payroll: 2_000,
                infrastructure: 500,
                debtService: 100,
                aiServices: 0
            })
        });
        const macroEarly = makeMacro({ yearsElapsed: 1 });
        expect(calculateSmoothedWeeklyDiscretionary(company, undefined)).toBe(
            calculateSmoothedWeeklyDiscretionary(company, macroEarly)
        );
    });
});
