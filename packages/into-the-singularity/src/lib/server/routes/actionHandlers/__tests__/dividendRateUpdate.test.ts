import { describe, it, expect } from 'vitest';
import { handleDividendRateUpdate, isCompanyInDistressForDividends, MAX_DIVIDEND_RATE_PERCENT } from '../basicHandlers';
import type { Company } from '#lib/game/types.js';

function makeCompany(overrides: Partial<Company> = {}): Company {
    return {
        id: 'c1',
        name: 'Test Co',
        founderId: 'founder-1',
        industry: 'ai_ml',
        location: 'san_francisco',
        status: 'active',
        cash: 1_000_000,
        creditLine: 0,
        creditUsed: 0,
        totalDebt: 0,
        dailyRevenue: 0,
        dailyCosts: {
            payroll: 0,
            aiServices: 0,
            infrastructure: 0,
            debtService: 0,
            rdSpend: 0,
            marketingSpend: 0,
            total: 0
        },
        weeklyRevenue: 0,
        trailingAnnualRevenue: 0,
        revenueGrowthRate: 0,
        valuation: 5_000_000,
        valuationAtStartOfYear: 5_000_000,
        sharesOutstanding: 1_000_000,
        sharePrice: 5,
        profitMargin: 0,
        netWorth: 6_000_000,
        marketShare: 0.01,
        productQuality: 50,
        brandStrength: 50,
        humanEmployees: 0,
        aiEmployees: { assistants: 0, workers: 0, managers: 0, executives: 0 },
        humanWorkforce: { count: 0, averageSalary: 0 },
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
        portfolio: { stock_index: 0, bond_index: 0, gold: 0, bitcoin: 0, real_estate: 0, player_companies: new Map() },
        techState: {
            cumulativeRDSpend: 0,
            rdEfficiency: 1,
            milestoneProgress: new Map(),
            unlockedMilestones: [],
            firstMoverBonuses: new Map(),
            rdFocus: null,
            unlockedPatents: [],
            patentProgress: new Map()
        },
        humanityMetrics: { jobsCreatedNet: 0, massLayoffs: 0 },
        timeVote: 1,
        ...overrides
    } as unknown as Company;
}

describe('handleDividendRateUpdate', () => {
    it('accepts a valid rate within bounds and stores it on the company', () => {
        const c = makeCompany();
        expect(handleDividendRateUpdate(c, { rate: 3.5 })).toBeNull();
        expect(c.dividendRate).toBe(3.5);
    });

    it('accepts boundary value 0', () => {
        const c = makeCompany({ dividendRate: 5 });
        expect(handleDividendRateUpdate(c, { rate: 0 })).toBeNull();
        expect(c.dividendRate).toBe(0);
    });

    it('accepts boundary value 7 (the inclusive upper bound)', () => {
        const c = makeCompany();
        expect(handleDividendRateUpdate(c, { rate: MAX_DIVIDEND_RATE_PERCENT })).toBeNull();
        expect(c.dividendRate).toBe(MAX_DIVIDEND_RATE_PERCENT);
    });

    it('rejects > 7 with no state change', () => {
        const c = makeCompany({ dividendRate: 2 });
        const err = handleDividendRateUpdate(c, { rate: 7.1 });
        expect(err).not.toBeNull();
        expect(c.dividendRate).toBe(2);
    });

    it('rejects negative rate with no state change', () => {
        const c = makeCompany({ dividendRate: 2 });
        const err = handleDividendRateUpdate(c, { rate: -0.01 });
        expect(err).not.toBeNull();
        expect(c.dividendRate).toBe(2);
    });

    it('rejects NaN / Infinity / non-number with no state change', () => {
        for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 'three', null, undefined]) {
            const c = makeCompany({ dividendRate: 2 });
            const err = handleDividendRateUpdate(c, { rate: bad as unknown });
            expect(err).not.toBeNull();
            expect(c.dividendRate).toBe(2);
        }
    });

    it('rejects when company is not active', () => {
        const c = makeCompany({ status: 'bankrupt' });
        const err = handleDividendRateUpdate(c, { rate: 3 });
        expect(err).not.toBeNull();
    });

    it('clamps to 0 when company is in distress (negative cash)', () => {
        const c = makeCompany({ cash: -1 });
        expect(handleDividendRateUpdate(c, { rate: 5 })).toBeNull();
        expect(c.dividendRate).toBe(0);
    });

    it('allows positive rate when leverage is high but liquidity is non-negative', () => {
        const c = makeCompany({ totalDebt: 10_000_000, netWorth: 1_000_000, cash: 100 });
        expect(handleDividendRateUpdate(c, { rate: 5 })).toBeNull();
        expect(c.dividendRate).toBe(5);
    });

    it('still accepts rate=0 in distress', () => {
        const c = makeCompany({ cash: -1, dividendRate: 5 });
        expect(handleDividendRateUpdate(c, { rate: 0 })).toBeNull();
        expect(c.dividendRate).toBe(0);
    });
});

describe('isCompanyInDistressForDividends', () => {
    it('returns false for healthy company', () => {
        expect(isCompanyInDistressForDividends(makeCompany())).toBe(false);
    });
    it('returns true when cash is negative', () => {
        expect(isCompanyInDistressForDividends(makeCompany({ cash: -1 }))).toBe(true);
    });
    it('returns false when leverage is high but treasury is liquid', () => {
        expect(
            isCompanyInDistressForDividends(makeCompany({ totalDebt: 10_000_000, netWorth: 1_000_000, cash: 1 }))
        ).toBe(false);
    });
    it('counts BTC treasury as liquid for distress gating', () => {
        expect(
            isCompanyInDistressForDividends(
                makeCompany({
                    cash: -100,
                    portfolio: {
                        stock_index: 0,
                        bond_index: 0,
                        gold: 0,
                        bitcoin: 200,
                        real_estate: 0,
                        player_companies: new Map()
                    }
                })
            )
        ).toBe(false);
    });
    it('counts unused credit as liquid for distress gating', () => {
        expect(isCompanyInDistressForDividends(makeCompany({ cash: -100, creditLine: 500, creditUsed: 200 }))).toBe(
            false
        );
    });
});
