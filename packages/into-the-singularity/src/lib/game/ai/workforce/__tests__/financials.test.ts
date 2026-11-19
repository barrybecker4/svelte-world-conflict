import { describe, expect, it } from 'vitest';
import { getWeeklyFinancials, isInHiringDistress } from '../financials';
import { minimalCompany } from '#lib/game/ai/__tests__/aiTestHelpers.js';

describe('isInHiringDistress', () => {
    it('trips on any revenue shortfall when cash is non-positive (no longer needs costs > 110%)', () => {
        const company = minimalCompany({
            id: 'c',
            cash: 0,
            valuation: 10_000_000,
            dailyRevenue: 10_000,
            dailyCosts: {
                payroll: 10_500,
                aiServices: 0,
                infrastructure: 0,
                debtService: 0,
                rdSpend: 0,
                marketingSpend: 0,
                total: 10_500
            }
        });
        const financials = getWeeklyFinancials(company);
        expect(isInHiringDistress(financials, company)).toBe(true);
    });

    it('still requires costs to exceed revenue (no distress when break-even)', () => {
        const company = minimalCompany({
            id: 'c',
            cash: 0,
            valuation: 10_000_000,
            dailyRevenue: 10_000,
            dailyCosts: {
                payroll: 10_000,
                aiServices: 0,
                infrastructure: 0,
                debtService: 0,
                rdSpend: 0,
                marketingSpend: 0,
                total: 10_000
            }
        });
        const financials = getWeeklyFinancials(company);
        expect(isInHiringDistress(financials, company)).toBe(false);
    });

    it('trips when cash is deeply negative regardless of valuation size', () => {
        const company = minimalCompany({
            id: 'c',
            cash: -500_000,
            valuation: 1_000_000_000,
            dailyRevenue: 10_000,
            dailyCosts: {
                payroll: 11_000,
                aiServices: 0,
                infrastructure: 0,
                debtService: 0,
                rdSpend: 0,
                marketingSpend: 0,
                total: 11_000
            }
        });
        const financials = getWeeklyFinancials(company);
        expect(isInHiringDistress(financials, company)).toBe(true);
    });

    it('does not trip when cash is high and costs are barely above revenue', () => {
        const company = minimalCompany({
            id: 'c',
            cash: 100_000_000,
            valuation: 10_000_000,
            dailyRevenue: 10_000,
            dailyCosts: {
                payroll: 10_500,
                aiServices: 0,
                infrastructure: 0,
                debtService: 0,
                rdSpend: 0,
                marketingSpend: 0,
                total: 10_500
            }
        });
        const financials = getWeeklyFinancials(company);
        expect(isInHiringDistress(financials, company)).toBe(false);
    });
});
