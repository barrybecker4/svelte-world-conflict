import { describe, expect, it } from 'vitest';
import { normalizeCompanyDollarFields } from '../moneyRounding';
import type { Company, MacroState } from '#lib/game/types.js';

describe('normalizeCompanyDollarFields', () => {
    it('preserves fractional averageSalary on Bitcoin standard (sub-1 BTC annual wage)', () => {
        const macro = { monetaryStandard: 'bitcoin' } as MacroState;
        const company = {
            humanWorkforce: { count: 100, averageSalary: 0.000000015 },
            cash: 0,
            creditLine: 0,
            creditUsed: 0,
            totalDebt: 0,
            dailyRevenue: 0,
            weeklyRevenue: 0,
            trailingAnnualRevenue: 0,
            valuation: 0,
            humanEmployees: 100,
            dailyCosts: {
                payroll: 0,
                aiServices: 0,
                infrastructure: 0,
                debtService: 0,
                rdSpend: 0,
                marketingSpend: 0,
                total: 0
            }
        } as unknown as Company;

        normalizeCompanyDollarFields(company, macro);

        expect(company.humanWorkforce.averageSalary).toBe(0.000000015);
    });

    it('rounds averageSalary to whole units in fiat mode', () => {
        const macro = { monetaryStandard: 'fiat' } as MacroState;
        const company = {
            humanWorkforce: { count: 100, averageSalary: 99_500.4 },
            cash: 0,
            creditLine: 0,
            creditUsed: 0,
            totalDebt: 0,
            dailyRevenue: 0,
            weeklyRevenue: 0,
            trailingAnnualRevenue: 0,
            valuation: 0,
            humanEmployees: 100,
            dailyCosts: {
                payroll: 0,
                aiServices: 0,
                infrastructure: 0,
                debtService: 0,
                rdSpend: 0,
                marketingSpend: 0,
                total: 0
            }
        } as unknown as Company;

        normalizeCompanyDollarFields(company, macro);

        expect(company.humanWorkforce.averageSalary).toBe(99_500);
    });
});
