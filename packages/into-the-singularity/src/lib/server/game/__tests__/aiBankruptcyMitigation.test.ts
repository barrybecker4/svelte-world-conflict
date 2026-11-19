import { describe, expect, it } from 'vitest';
import { minimalCompany, minimalGameState, minimalMacro } from '#lib/game/ai/__tests__/aiTestHelpers.js';
import { applyAiBankruptcyMitigation } from '../weekly/aiBankruptcyMitigation';

function aiPresetCompany(overrides: Parameters<typeof minimalCompany>[0]) {
    return minimalCompany({
        isAI: true,
        aiDifficulty: 'medium',
        location: 'austin',
        dailyRevenue: 100_000,
        dailyCosts: {
            payroll: 80_000,
            aiServices: 0,
            infrastructure: 20_000,
            debtService: 0,
            rdSpend: 0,
            marketingSpend: 0,
            total: 100_000
        },
        weeklyBudget: {
            rdPercent: 40,
            marketingPercent: 30,
            engineeringPercent: 10,
            manufacturingPercent: 10,
            aiPayrollPercent: 60,
            hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
            investmentOrders: [{ asset: 'bitcoin', type: 'market', side: 'buy', amount: 500_000 }],
            stockBuybackAmount: 50_000
        },
        dividendRate: 3,
        ...overrides
    });
}

describe('applyAiBankruptcyMitigation operating discipline', () => {
    it('is a no-op for non-AI companies', () => {
        const company = aiPresetCompany({ id: 'human-founder', isAI: false, cash: -1_000_000 });
        const state = minimalGameState({
            currentDate: new Date('2035-06-01'),
            macro: minimalMacro(),
            companies: new Map([[company.id, company]])
        });

        applyAiBankruptcyMitigation(company, state);
        expect(company.weeklyBudget.aiPayrollPercent).toBe(60);
        expect(company.weeklyBudget.rdPercent).toBe(40);
    });

    it('halves aiPayrollPercent under mild cash stress but keeps RD/marketing', () => {
        const company = aiPresetCompany({
            id: 'mild',
            // weeklyFixed = 100_000 * 7 = 700_000. cash/weeklyFixed ≈ 43 weeks → mild via profitMargin.
            cash: 30_000_000,
            profitMargin: -0.05
        });
        const state = minimalGameState({
            currentDate: new Date('2035-06-01'),
            macro: minimalMacro(),
            companies: new Map([[company.id, company]])
        });

        applyAiBankruptcyMitigation(company, state);
        expect(company.weeklyBudget.aiPayrollPercent).toBe(30);
        expect(company.weeklyBudget.rdPercent).toBe(40);
        expect(company.weeklyBudget.marketingPercent).toBe(30);
    });

    it('zeros aiPayrollPercent and caps RD/marketing to industry minimums under severe stress', () => {
        const company = aiPresetCompany({
            id: 'severe',
            // weeklyFixed = 700_000. 5M/700k ≈ 7.1 weeks → severe (runway 4..12 AND profitMargin<0).
            cash: 5_000_000,
            profitMargin: -0.05
        });
        const state = minimalGameState({
            currentDate: new Date('2035-06-01'),
            macro: minimalMacro(),
            companies: new Map([[company.id, company]])
        });

        applyAiBankruptcyMitigation(company, state);
        expect(company.weeklyBudget.aiPayrollPercent).toBe(0);
        expect(company.weeklyBudget.rdPercent).toBeLessThanOrEqual(40);
        expect(company.weeklyBudget.marketingPercent).toBeLessThanOrEqual(30);
        expect(company.weeklyBudget.stockBuybackAmount).toBe(0);
        expect(company.dividendRate).toBe(0);
    });

    it('drops cash-funded buy orders and reserves the majority of discretionary under critical stress', () => {
        const company = aiPresetCompany({
            id: 'critical',
            cash: -100_000,
            profitMargin: -0.1
        });
        const state = minimalGameState({
            currentDate: new Date('2035-06-01'),
            macro: minimalMacro(),
            companies: new Map([[company.id, company]])
        });

        applyAiBankruptcyMitigation(company, state);
        expect(company.weeklyBudget.aiPayrollPercent).toBe(0);
        expect(company.weeklyBudget.stockBuybackAmount).toBe(0);
        expect(company.dividendRate).toBe(0);
        const allocated =
            company.weeklyBudget.rdPercent +
            company.weeklyBudget.marketingPercent +
            company.weeklyBudget.engineeringPercent +
            company.weeklyBudget.manufacturingPercent;
        expect(allocated).toBeLessThanOrEqual(20.0001);
        const buyOrders = company.weeklyBudget.investmentOrders.filter(o => o.side === 'buy');
        expect(buyOrders).toHaveLength(0);
    });

    it('leaves budget untouched when the company is comfortably profitable', () => {
        const company = aiPresetCompany({
            id: 'healthy',
            cash: 100_000_000,
            profitMargin: 0.12
        });
        const state = minimalGameState({
            currentDate: new Date('2035-06-01'),
            macro: minimalMacro(),
            companies: new Map([[company.id, company]])
        });

        applyAiBankruptcyMitigation(company, state);
        expect(company.weeklyBudget.aiPayrollPercent).toBe(60);
        expect(company.weeklyBudget.rdPercent).toBe(40);
        expect(company.weeklyBudget.marketingPercent).toBe(30);
        expect(company.weeklyBudget.investmentOrders).toHaveLength(1);
    });
});
