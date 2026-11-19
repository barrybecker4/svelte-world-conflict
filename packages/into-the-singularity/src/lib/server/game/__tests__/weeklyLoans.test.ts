import { describe, it, expect } from 'vitest';
import { processWeeklyLoans } from '../weekly/weeklyLoans';
import type { Company } from '#lib/game/types.js';
import { makeMacro } from '#lib/game/company/testUtils/factories.js';
import { originateLoan } from '#lib/game/market/companyLoanLifecycle.js';

function baseCompany(overrides: Partial<Company> = {}): Company {
    const macro = makeMacro();
    const c: Company = {
        id: 'c1',
        name: 'Co',
        founderId: 'p1',
        industry: 'ai_ml',
        location: 'san_francisco',
        status: 'active',
        cash: 1000,
        creditLine: 500,
        creditUsed: 0,
        totalDebt: 0,
        dailyRevenue: 0,
        dailyCosts: {} as Company['dailyCosts'],
        weeklyRevenue: 0,
        trailingAnnualRevenue: 0,
        revenueGrowthRate: 0,
        valuation: 1e6,
        valuationAtStartOfYear: 1e6,
        sharesOutstanding: 1e6,
        sharePrice: 1,
        profitMargin: 0,
        netWorth: 1e6,
        marketShare: 0.01,
        productQuality: 50,
        brandStrength: 50,
        humanEmployees: 1,
        aiEmployees: { assistants: 0, workers: 0, managers: 0, executives: 0 },
        humanWorkforce: { count: 1, averageSalary: 100_000 },
        weeklyBudget: {
            rdPercent: 0,
            marketingPercent: 0,
            engineeringPercent: 0,
            manufacturingPercent: 0,
            aiPayrollPercent: 0,
            hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
            investmentOrders: []
        },
        weeklyBudgetRemaining: 0,
        portfolio: {
            stock_index: 0,
            bond_index: 0,
            gold: 0,
            bitcoin: 0,
            real_estate: 0,
            player_companies: new Map()
        },
        activeLoans: [],
        techState: {} as Company['techState'],
        humanityMetrics: {} as Company['humanityMetrics'],
        timeVote: 1,
        ...overrides
    };
    return c;
}

describe('processWeeklyLoans', () => {
    it('reduces principal and syncs debt when loan exists', () => {
        const c = baseCompany({ creditLine: 10_000 });
        expect(originateLoan(c, makeMacro(), 200, 1)).toBeNull();
        expect(c.totalDebt).toBe(200);
        expect(c.cash).toBe(1200);

        processWeeklyLoans(c);
        expect(c.activeLoans?.length).toBe(1);
        expect(c.activeLoans![0].principalRemaining).toBeLessThan(200);
        expect(c.totalDebt).toBe(c.activeLoans![0].principalRemaining);
        expect(c.creditUsed).toBe(c.totalDebt);
    });

    it('eventually clears a small 1-year loan', () => {
        const c = baseCompany({ creditLine: 1e9, cash: 1e9 });
        const macro = makeMacro({ interestRate: 0.01 });
        expect(originateLoan(c, macro, 100, 1)).toBeNull();
        for (let i = 0; i < 60; i++) {
            processWeeklyLoans(c);
            if (!c.activeLoans?.length) break;
        }
        expect(c.activeLoans?.length ?? 0).toBe(0);
        expect(c.totalDebt).toBe(0);
    });
});
