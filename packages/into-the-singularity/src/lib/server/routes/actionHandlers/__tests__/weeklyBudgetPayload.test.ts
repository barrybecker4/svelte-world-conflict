import { describe, it, expect } from 'vitest';
import { validateAndMergeWeeklyBudget } from '../weeklyBudgetPayload';
import type { WeeklyBudget } from '#lib/game/types.js';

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
    investmentOrders: []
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

    it('preserves rdSafetyShare from previous when omitted from payload', () => {
        const prev = { ...basePrevious, rdSafetyShare: 30 };
        const result = validateAndMergeWeeklyBudget(
            {
                rdPercent: 10,
                marketingPercent: 10,
                engineeringPercent: 10,
                manufacturingPercent: 10,
                aiPayrollPercent: 5,
                hiringPlan: prev.hiringPlan,
                investmentOrders: []
            },
            prev
        );
        expect(typeof result).not.toBe('string');
        if (typeof result !== 'string') expect(result.rdSafetyShare).toBe(30);
    });

    it('accepts rdSafetyShare in valid range and stores it', () => {
        const result = validateAndMergeWeeklyBudget({ ...basePrevious, rdSafetyShare: 42 }, basePrevious);
        expect(typeof result).not.toBe('string');
        if (typeof result !== 'string') expect(result.rdSafetyShare).toBe(42);
    });

    it('accepts boundary values (0 and 100) for rdSafetyShare', () => {
        const r0 = validateAndMergeWeeklyBudget({ ...basePrevious, rdSafetyShare: 0 }, basePrevious);
        const r100 = validateAndMergeWeeklyBudget({ ...basePrevious, rdSafetyShare: 100 }, basePrevious);
        expect(typeof r0).not.toBe('string');
        expect(typeof r100).not.toBe('string');
    });

    it('rejects rdSafetyShare > 100', () => {
        const result = validateAndMergeWeeklyBudget({ ...basePrevious, rdSafetyShare: 101 }, basePrevious);
        expect(typeof result).toBe('string');
        expect(result as string).toContain('rdSafetyShare');
    });

    it('rejects rdSafetyShare < 0', () => {
        const result = validateAndMergeWeeklyBudget({ ...basePrevious, rdSafetyShare: -1 }, basePrevious);
        expect(typeof result).toBe('string');
        expect(result as string).toContain('rdSafetyShare');
    });

    it('rejects non-finite rdSafetyShare', () => {
        for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 'fifty']) {
            const result = validateAndMergeWeeklyBudget({ ...basePrevious, rdSafetyShare: bad }, basePrevious);
            expect(typeof result).toBe('string');
        }
    });
});
