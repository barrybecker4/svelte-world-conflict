import { describe, it, expect } from 'vitest';
import { validateAndMergeWeeklyBudget } from '../weeklyBudgetPayload';
import type { WeeklyBudget } from '$lib/game/types';

const basePrevious: WeeklyBudget = {
    rdPercent: 10,
    marketingPercent: 10,
    engineeringPercent: 10,
    manufacturingPercent: 10,
    aiPayrollPercent: 5,
    hiringPlan: {
        humans: 0,
        aiAssistants: 0,
        aiWorkers: 0,
        aiManagers: 0,
        aiExecutives: 0
    },
    investmentOrders: [],
    loanRequest: 0,
    loanRepayment: 0
};

describe('validateAndMergeWeeklyBudget', () => {
    it('accepts valid payload and preserves aiPayrollPercent', () => {
        const payload = {
            ...basePrevious,
            aiPayrollPercent: 42,
            rdPercent: 0,
            marketingPercent: 0,
            engineeringPercent: 50,
            manufacturingPercent: 50
        };
        const result = validateAndMergeWeeklyBudget(payload, basePrevious);
        expect(typeof result).not.toBe('string');
        if (typeof result !== 'string') {
            expect(result.aiPayrollPercent).toBe(42);
        }
    });

    it('rejects when main four buckets sum over 100', () => {
        const payload = {
            ...basePrevious,
            rdPercent: 100,
            marketingPercent: 1,
            engineeringPercent: 0,
            manufacturingPercent: 0
        };
        const result = validateAndMergeWeeklyBudget(payload, basePrevious);
        expect(typeof result).toBe('string');
        expect(result as string).toContain('Invalid');
    });

    it('rejects non-object payload', () => {
        expect(validateAndMergeWeeklyBudget(null, basePrevious)).toContain('Invalid');
    });
});
