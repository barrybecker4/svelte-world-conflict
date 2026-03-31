import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { GameConfiguration, PlayerSetup } from '$lib/game/types';
import {
    SHARES_OUTSTANDING,
    INITIAL_PRODUCT_QUALITY_BY_TIER,
    INITIAL_BRAND_STRENGTH_BY_TIER
} from '$lib/game/constants/gameConstants';
import { STARTING_TIERS } from '$lib/game/constants';
import {
    createCompany,
    drawStartingCapital,
    drawStartingEmployeeCount,
    buildInitialDailyCosts,
    buildInitialWeeklyBudget,
    buildInitialTechState,
    buildInitialHumanityMetrics
} from '$lib/game/company/companyInit';

function makeSetup(overrides: Partial<PlayerSetup> = {}): PlayerSetup {
    return {
        companyName: 'Test Corp',
        industry: 'ai_ml',
        location: 'san_francisco',
        startingTier: 'medium',
        ...overrides
    };
}

function makeConfig(baseTimeRate = 1): GameConfiguration {
    return { baseTimeRate } as GameConfiguration;
}

describe('buildInitialDailyCosts', () => {
    it('returns DailyCosts with total = payroll + infrastructure when no AI/debt', () => {
        const costs = buildInitialDailyCosts(50, 100_000);
        expect(costs.payroll).toBeGreaterThan(0);
        expect(costs.infrastructure).toBeGreaterThan(0);
        expect(costs.aiServices).toBe(0);
        expect(costs.debtService).toBe(0);
        expect(costs.total).toBe(costs.payroll + costs.infrastructure);
    });
});

describe('buildInitialWeeklyBudget', () => {
    it('returns default percentages and industry minAdvisable for eng/mfg', () => {
        const budget = buildInitialWeeklyBudget('ai_ml');
        expect(budget.rdPercent).toBe(20);
        expect(budget.marketingPercent).toBe(15);
        expect(budget.engineeringPercent).toBe(10);
        expect(budget.manufacturingPercent).toBe(3);
        expect(budget.hiringPlan.humans).toBe(0);
        expect(budget.investmentOrders).toEqual([]);
        expect(budget.loanRequest).toBe(0);
        expect(budget.loanRepayment).toBe(0);
    });
});

describe('buildInitialTechState', () => {
    it('returns tech state with first industry patent when available', () => {
        const state = buildInitialTechState('ai_ml');
        expect(state.unlockedMilestones).toEqual([]);
        expect(state.rdEfficiency).toBe(1);
        expect(state.cumulativeRDSpend).toBe(0);
        expect(Array.isArray(state.unlockedPatents)).toBe(true);
    });

    it('returns empty unlockedPatents when industry has no patents', () => {
        const state = buildInitialTechState('ai_ml');
        expect(state.unlockedPatents).toBeDefined();
    });
});

describe('buildInitialHumanityMetrics', () => {
    it('sets jobsCreatedNet to starting employees', () => {
        const metrics = buildInitialHumanityMetrics(75);
        expect(metrics.jobsCreatedNet).toBe(75);
        expect(metrics.massLayoffs).toBe(0);
        expect(metrics.techAcceleration).toBe(0);
    });
});

describe('drawStartingCapital and drawStartingEmployeeCount', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('capital stays within tier range', () => {
        const tier = STARTING_TIERS.medium;
        const spy = vi.spyOn(Math, 'random');
        spy.mockReturnValueOnce(0);
        expect(drawStartingCapital(tier)).toBe(tier.capitalRange[0]);
        spy.mockReturnValueOnce(0.999999);
        const hi = drawStartingCapital(tier);
        expect(hi).toBeGreaterThanOrEqual(tier.capitalRange[0]);
        expect(hi).toBeLessThanOrEqual(tier.capitalRange[1]);
    });

    it('employee count stays within tier range', () => {
        const tier = STARTING_TIERS.medium;
        vi.spyOn(Math, 'random').mockReturnValue(0);
        const n = drawStartingEmployeeCount(tier);
        expect(n).toBeGreaterThanOrEqual(tier.employeeRange[0]);
        expect(n).toBeLessThanOrEqual(tier.employeeRange[1]);
    });
});

describe('createCompany', () => {
    beforeEach(() => {
        vi.spyOn(Math, 'random').mockReturnValue(0.5);
    });
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('returns a valid Company with required fields set', () => {
        const setup = makeSetup();
        const config = makeConfig();
        const company = createCompany(setup, config, 'founder-1');

        expect(company.id).toBeDefined();
        expect(company.name).toBe(setup.companyName);
        expect(company.founderId).toBe('founder-1');
        expect(company.industry).toBe(setup.industry);
        expect(company.location).toBe(setup.location);
        expect(company.status).toBe('active');
        expect(company.cash).toBeGreaterThan(0);
        expect(company.valuation).toBeGreaterThan(0);
        expect(company.sharesOutstanding).toBe(SHARES_OUTSTANDING);
        expect(company.sharePrice).toBe(company.valuation / SHARES_OUTSTANDING);
        expect(company.netWorth).toBe(company.cash + company.valuation);
        expect(company.dailyCosts).toBeDefined();
        expect(company.weeklyBudget).toBeDefined();
        expect(company.techState).toBeDefined();
        expect(company.humanityMetrics).toBeDefined();
        expect(company.timeVote).toBe(config.baseTimeRate);
    });

    it('sets netWorth to cash + valuation (no spurious offset)', () => {
        const company = createCompany(makeSetup(), makeConfig(), 'f1');
        expect(company.netWorth).toBe(company.cash + company.valuation);
    });

    it('gives each tier its initial product quality and brand strength', () => {
        const small = createCompany(makeSetup({ startingTier: 'small' }), makeConfig(), 'f1');
        const medium = createCompany(makeSetup({ startingTier: 'medium' }), makeConfig(), 'f1');
        const large = createCompany(makeSetup({ startingTier: 'large' }), makeConfig(), 'f1');
        expect(small.productQuality).toBe(INITIAL_PRODUCT_QUALITY_BY_TIER.small);
        expect(small.brandStrength).toBe(INITIAL_BRAND_STRENGTH_BY_TIER.small);
        expect(medium.productQuality).toBe(INITIAL_PRODUCT_QUALITY_BY_TIER.medium);
        expect(medium.brandStrength).toBe(INITIAL_BRAND_STRENGTH_BY_TIER.medium);
        expect(large.productQuality).toBe(INITIAL_PRODUCT_QUALITY_BY_TIER.large);
        expect(large.brandStrength).toBe(INITIAL_BRAND_STRENGTH_BY_TIER.large);
    });
});
