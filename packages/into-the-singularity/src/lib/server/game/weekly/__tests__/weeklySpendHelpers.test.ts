import { describe, it, expect } from 'vitest';
import { calculateWeeklySpending } from '../weeklySpendHelpers';
import { makeCompany, makeWeeklyBudget } from '#lib/game/company/testUtils/factories.js';

describe('calculateWeeklySpending', () => {
    it('uses weeklyBudgetRemaining when defined', () => {
        const company = makeCompany({
            weeklyBudgetRemaining: 1_000_000,
            weeklyBudget: makeWeeklyBudget({ rdPercent: 10 })
        });
        expect(calculateWeeklySpending(company, 'rd')).toBe(100_000);
        expect(calculateWeeklySpending(company, 'marketing')).toBe(150_000);
    });
});
