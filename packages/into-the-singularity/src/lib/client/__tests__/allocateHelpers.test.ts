import { describe, it, expect } from 'vitest';
import {
    computeBuybackPreview,
    normalizeBudgetPercentages,
    weeklyBudgetEquals,
    MIN_SHARES_OUTSTANDING
} from '../allocateHelpers';

describe('computeBuybackPreview', () => {
    const company = {
        status: 'active',
        sharePrice: 10,
        sharesOutstanding: 200_000,
        valuation: 2_000_000,
        cash: 500_000
    } as any;

    it('returns null when company null or not active', () => {
        expect(computeBuybackPreview(null, 1000)).toBe(null);
        expect(computeBuybackPreview({ ...company, status: 'bankrupt' }, 1000)).toBe(null);
    });

    it('returns null when amount <= 0 or sharePrice <= 0', () => {
        expect(computeBuybackPreview(company, 0)).toBe(null);
        expect(computeBuybackPreview({ ...company, sharePrice: 0 }, 1000)).toBe(null);
    });

    it('returns success with sharesRetired and newPrice', () => {
        const result = computeBuybackPreview(company, 100_000);
        expect(result).not.toBe(null);
        expect(result).not.toHaveProperty('error');
        if (result && 'sharesRetired' in result) {
            expect(result.sharesRetired).toBe(10_000);
            expect(result.newPrice).toBe(2_000_000 / 190_000);
            expect(result.valid).toBe(true);
        }
    });

    it('returns error when would go below min shares', () => {
        const lowShareCompany = { ...company, sharesOutstanding: 50_000, valuation: 500_000 };
        const result = computeBuybackPreview(lowShareCompany, 410_000);
        expect(result).not.toBe(null);
        expect(result).toHaveProperty('error');
        if (result && 'error' in result) {
            expect(result.error).toContain('minimum');
        }
    });
});

describe('normalizeBudgetPercentages', () => {
    it('returns budget unchanged when allocated <= 100', () => {
        const budget = {
            rdPercent: 25,
            marketingPercent: 25,
            engineeringPercent: 25,
            manufacturingPercent: 25,
            aiPayrollPercent: 0,
            hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
            investmentOrders: [],
            loanRequest: 0,
            loanRepayment: 0
        } as any;
        expect(normalizeBudgetPercentages(budget)).toBe(budget);
    });

    it('scales to 100 when allocated > 100', () => {
        const budget = {
            rdPercent: 40,
            marketingPercent: 40,
            engineeringPercent: 40,
            manufacturingPercent: 40,
            aiPayrollPercent: 0,
            hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
            investmentOrders: [],
            loanRequest: 0,
            loanRepayment: 0
        } as any;
        const result = normalizeBudgetPercentages(budget);
        expect(result.rdPercent).toBe(25);
        expect(result.marketingPercent).toBe(25);
        expect(result.engineeringPercent).toBe(25);
        expect(result.manufacturingPercent).toBe(25);
    });
});

describe('weeklyBudgetEquals', () => {
    const base = {
        rdPercent: 10,
        marketingPercent: 10,
        engineeringPercent: 10,
        manufacturingPercent: 10,
        aiPayrollPercent: 33,
        hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
        investmentOrders: [],
        loanRequest: 0,
        loanRepayment: 0
    } as any;

    it('returns true for equal budgets', () => {
        expect(weeklyBudgetEquals(base, { ...base })).toBe(true);
    });

    it('returns false when aiPayrollPercent differs', () => {
        expect(weeklyBudgetEquals(base, { ...base, aiPayrollPercent: 0 })).toBe(false);
    });
});
