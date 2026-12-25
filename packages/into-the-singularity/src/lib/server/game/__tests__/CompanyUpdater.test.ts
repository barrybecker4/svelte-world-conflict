import { describe, it, expect, vi } from 'vitest';
import { updateCompany } from '../loop/CompanyUpdater';
import type { Company, GameState, MacroState } from '#lib/game/types.js';
import { calculateValuation } from '#lib/game/company/formulas.js';
import { createInitialGameState } from '#lib/game/state/gameStateFactory.js';
import type { GameConfiguration, PlayerSetup } from '#lib/game/types.js';
import { BTC_AVAILABLE_SUPPLY, EXTERNAL_BTC_HOLDING_FRACTION } from '#lib/game/constants/gameConstants.js';
import { calculatePortfolioValue, createEmptyPortfolio } from '#lib/game/market/investments.js';

function minimalConfig(overrides: Partial<GameConfiguration> = {}): GameConfiguration {
    return {
        maxPlayers: 4,
        aiPlayerCount: 0,
        aiDifficulty: 'medium',
        startDate: new Date('2030-01-01'),
        endCondition: { type: 'lastPlayerStanding' },
        baseTimeRate: 1,
        startingTier: 'small',
        startingCapitalRange: [0, 0],
        startingEmployeeRange: [0, 0],
        initialAssetPrices: {
            stockIndex: 100,
            bondIndex: 100,
            goldPerOz: 2000,
            bitcoinPrice: 50000,
            realEstateIndex: 100
        },
        blackSwanMultiplier: 1,
        inflationVolatilityMultiplier: 1,
        btcPassiveAdoptionDailyK: 0.00042,
        wealthWeight: 0.7,
        humanityWeight: 0.3,
        ...overrides
    } as GameConfiguration;
}

function minimalSetup(overrides: Partial<PlayerSetup> = {}): PlayerSetup {
    return {
        companyName: 'Test Co',
        industry: 'ai_ml',
        location: 'san_francisco',
        startingTier: 'small',
        ...overrides
    };
}

/** A company well past the grace period, with no staff and no holdings. */
function establishedCompany(monetaryStandard: MacroState['monetaryStandard'] = 'fiat') {
    const config = minimalConfig({ startDate: new Date('2030-01-01') });
    const state = createInitialGameState(config, minimalSetup(), 'player-1');
    const company = Array.from(state.companies.values())[0];
    state.currentDate = new Date('2030-01-10');
    state.macro.monetaryStandard = monetaryStandard;
    company.humanEmployees = 0;
    company.aiEmployees = { assistants: 0, workers: 0, managers: 0, executives: 0 };
    company.portfolio = createEmptyPortfolio();
    company.totalDebt = 0;
    company.sharesOutstanding = 10_000_000;
    return { state, company };
}

const HUGE_STOCK_INDEX_UNITS = 1e12;

describe('updateCompany automatic bankruptcy waiver', () => {
    it('stays active with negative cash and a huge portfolio when raw valuation is zero', () => {
        const { state, company } = establishedCompany();
        company.valuation = 1_000_000;
        company.trailingAnnualRevenue = 1000;
        company.cash = -1e9;
        company.portfolio.stock_index = HUGE_STOCK_INDEX_UNITS;
        expect(calculateValuation(company, state.macro)).toBe(0);

        updateCompany(company, state);

        expect(company.status).toBe('active');
        expect(company.netWorth).toBeGreaterThan(1e13);
    });

    it('lets a solvent company with zero valuation recover once it has revenue', () => {
        const { state, company } = establishedCompany();
        company.valuation = 0;
        company.trailingAnnualRevenue = 1e9;
        company.cash = 0;
        company.portfolio.stock_index = HUGE_STOCK_INDEX_UNITS;

        updateCompany(company, state);

        expect(company.status).toBe('active');
        expect(company.valuation).toBeGreaterThan(0);
        expect(company.sharePrice).toBeGreaterThan(0);
    });

    it.each(['fiat', 'transitional'] as const)(
        'does not delist under %s when cash is thin and the portfolio is huge',
        monetaryStandard => {
            const { state, company } = establishedCompany(monetaryStandard);
            company.valuation = 80_000;
            company.trailingAnnualRevenue = 1;
            company.cash = 0;
            company.portfolio.stock_index = HUGE_STOCK_INDEX_UNITS;

            updateCompany(company, state);

            expect(company.sharePrice).toBeLessThan(0.01);
            expect(company.status).toBe('active');
        }
    );

    it('still declares valuation bankruptcy when debt exceeds assets', () => {
        const { state, company } = establishedCompany();
        company.valuation = 1_000_000;
        company.trailingAnnualRevenue = 1000;
        company.cash = 0;
        company.totalDebt = 1e15;
        company.portfolio.stock_index = HUGE_STOCK_INDEX_UNITS;

        updateCompany(company, state);

        expect(company.status).toBe('bankrupt');
        expect(company.bankruptcyCause?.details?.mechanism).toBe('valuation_zero');
    });

    it('still delists under fiat when debt exceeds assets', () => {
        const { state, company } = establishedCompany();
        company.valuation = 80_000;
        company.trailingAnnualRevenue = 1e9;
        company.cash = 0;
        // Exceeds assets while staying small enough for revenue to keep raw valuation positive.
        company.totalDebt = 1_000_000;
        company.sharesOutstanding = 1e18;

        updateCompany(company, state);

        expect(company.status).toBe('bankrupt');
        expect(company.bankruptcyCause?.details?.mechanism).toBe('share_price_delisting');
    });
});

describe('updateCompany', () => {
    it('leaves company bankrupt and does not append another bankruptcy event', () => {
        const config = minimalConfig();
        const state = createInitialGameState(config, minimalSetup(), 'player-1');
        const company = Array.from(state.companies.values())[0];
        company.status = 'bankrupt';
        company.valuation = 0;
        company.sharePrice = 0;
        const eventLogLenBefore = state.eventLog.length;

        updateCompany(company, state);

        expect(company.status).toBe('bankrupt');
        expect(company.valuation).toBe(0);
        expect(company.sharePrice).toBe(0);
        expect(state.eventLog.length).toBe(eventLogLenBefore);
    });

    it('applies deterministic idiosyncratic noise: same seed yields same valuation delta', () => {
        const randomRestore = vi.spyOn(Math, 'random').mockReturnValue(0.5);
        try {
            const config = minimalConfig();
            const state1 = createInitialGameState(config, minimalSetup(), 'player-1');
            const state2 = createInitialGameState(config, minimalSetup(), 'player-1');
            const company1 = Array.from(state1.companies.values())[0];
            const company2 = Array.from(state2.companies.values())[0];
            company1.id = 'deterministic-test-id';
            company2.id = 'deterministic-test-id';
            company1.valuation = 10_000_000;
            company2.valuation = 10_000_000;
            company1.trailingAnnualRevenue = 1_000_000;
            company2.trailingAnnualRevenue = 1_000_000;

            updateCompany(company1, state1);
            updateCompany(company2, state2);

            expect(company1.sharePrice).toBe(company2.sharePrice);
        } finally {
            randomRestore.mockRestore();
        }
    });

    it('under bitcoin standard keeps net worth within allocable supply when previous valuation was corrupt (USD-scale)', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.5);
        try {
            const config = minimalConfig();
            const state = createInitialGameState(config, minimalSetup(), 'player-1');
            const company = Array.from(state.companies.values())[0];

            state.macro.monetaryStandard = 'bitcoin';
            state.macro.assetPrices = state.macro.assetPrices ?? {};
            state.macro.assetPrices.bitcoin = 100_000;
            state.macro.btcCirculatingSupply = BTC_AVAILABLE_SUPPLY;
            state.macro.globalGdp = 1e14;
            state.macro.globalGdpBtc = 1e6;
            state.macro.btcPerDollarAtTransition = 1 / 100_000;

            company.cash = 1000;
            company.valuation = 50_000_000;
            company.trailingAnnualRevenue = 100;
            company.totalDebt = 0;
            if (!company.portfolio)
                company.portfolio = {
                    stock_index: 0,
                    bond_index: 0,
                    gold: 0,
                    bitcoin: 0,
                    real_estate: 0,
                    player_companies: new Map()
                };
            company.portfolio.stock_index = 0;
            company.portfolio.real_estate = 0;

            const cap = BTC_AVAILABLE_SUPPLY * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
            expect(company.valuation).toBeGreaterThan(cap);

            updateCompany(company, state);

            expect(company.netWorth).toBeLessThanOrEqual(cap * 1.01);
            expect(company.valuation).toBeLessThanOrEqual(cap * 1.01);
        } finally {
            vi.restoreAllMocks();
        }
    });

    it('sets netWorth to cash + portfolio - debt when declaring valuation bankruptcy', () => {
        const config = minimalConfig({ startDate: new Date('2030-01-01') });
        const state = createInitialGameState(config, minimalSetup(), 'player-1');
        const company = Array.from(state.companies.values())[0];
        state.currentDate = new Date('2030-01-10');
        company.valuation = 0;
        company.trailingAnnualRevenue = 0;
        company.cash = 50_000;
        company.totalDebt = 10_000;
        company.humanEmployees = 0;
        company.aiEmployees = { assistants: 0, workers: 0, managers: 0, executives: 0 };
        if (!company.portfolio) {
            company.portfolio = {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map()
            };
        }

        updateCompany(company, state);

        expect(company.status).toBe('bankrupt');
        expect(company.bankruptcyCause?.details?.mechanism).toBe('valuation_zero');
        expect(company.valuation).toBe(0);
        expect(company.sharePrice).toBe(0);
        const portfolioValue = calculatePortfolioValue(company.portfolio, state.macro, state.companies);
        expect(company.netWorth).toBe(company.cash + 0 + portfolioValue - (company.totalDebt ?? 0));
    });

    it('updates profitMargin before early return on valuation bankruptcy', () => {
        const config = minimalConfig({ startDate: new Date('2030-01-01') });
        const state = createInitialGameState(config, minimalSetup(), 'player-1');
        const company = Array.from(state.companies.values())[0];
        state.currentDate = new Date('2030-01-10');
        company.profitMargin = 0.42;
        company.valuation = 0;
        company.trailingAnnualRevenue = 0;
        company.humanEmployees = 0;
        company.aiEmployees = { assistants: 0, workers: 0, managers: 0, executives: 0 };

        updateCompany(company, state);

        expect(company.status).toBe('bankrupt');
        expect(company.profitMargin).toBeCloseTo(
            company.dailyRevenue > 0 ? (company.dailyRevenue - company.dailyCosts.total) / company.dailyRevenue : 0
        );
    });

    it('sets netWorth to cash + portfolio - debt when declaring share-price bankruptcy', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.5);
        try {
            const config = minimalConfig({ startDate: new Date('2030-01-01') });
            const state = createInitialGameState(config, minimalSetup(), 'player-1');
            const company = Array.from(state.companies.values())[0];
            state.currentDate = new Date('2030-01-10');
            state.macro.monetaryStandard = 'bitcoin';
            state.macro.globalGdpBtc = 1e6;
            state.macro.btcCirculatingSupply = BTC_AVAILABLE_SUPPLY;
            company.valuation = 100;
            company.sharesOutstanding = 10_000_000;
            company.sharePrice = 0.000001;
            company.sharePriceAtBtcTransition = 1;
            company.valuationAtStartOfYear = 10_000_000;
            company.cash = 1000;
            company.dailyCosts = {
                payroll: 0,
                aiServices: 0,
                infrastructure: 0,
                debtService: 0,
                rdSpend: 0,
                marketingSpend: 0,
                total: 10
            };
            company.totalDebt = 0;
            company.trailingAnnualRevenue = 1e6;
            company.humanEmployees = 0;
            company.aiEmployees = { assistants: 0, workers: 0, managers: 0, executives: 0 };
            if (!company.portfolio) {
                company.portfolio = {
                    stock_index: 0,
                    bond_index: 0,
                    gold: 0,
                    bitcoin: 0,
                    real_estate: 0,
                    player_companies: new Map()
                };
            }

            updateCompany(company, state);

            expect(company.status).toBe('bankrupt');
            expect(company.bankruptcyCause?.details?.mechanism).toBe('share_price_delisting');
            expect(company.valuation).toBe(0);
            expect(company.sharePrice).toBe(0);
            const portfolioValue = calculatePortfolioValue(company.portfolio, state.macro, state.companies);
            expect(company.netWorth).toBe(company.cash + 0 + portfolioValue - (company.totalDebt ?? 0));
        } finally {
            vi.restoreAllMocks();
        }
    });

    it('does not delist under bitcoin standard when operating cash is thin but valuation and net worth are large', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.5);
        try {
            const config = minimalConfig({ startDate: new Date('2030-01-01') });
            const state = createInitialGameState(config, minimalSetup(), 'player-1');
            const company = Array.from(state.companies.values())[0];
            state.currentDate = new Date('2030-01-15');
            state.macro.monetaryStandard = 'bitcoin';
            state.macro.globalGdpBtc = 1e6;
            state.macro.btcCirculatingSupply = BTC_AVAILABLE_SUPPLY;
            state.macro.bitcoinStandardTransitionDate = new Date('2030-01-02');
            company.sharePriceAtBtcTransition = 1;
            company.valuationAtStartOfYear = 1_000_000;
            const cap = BTC_AVAILABLE_SUPPLY * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
            company.valuation = cap * 0.45;
            company.sharesOutstanding = 1e24;
            company.cash = 0;
            company.totalDebt = 0;
            company.dailyCosts = {
                payroll: 0,
                aiServices: 0,
                infrastructure: 0,
                debtService: 0,
                rdSpend: 0,
                marketingSpend: 0,
                total: 1
            };
            company.trailingAnnualRevenue = 1e6;
            company.humanEmployees = 0;
            company.aiEmployees = { assistants: 0, workers: 0, managers: 0, executives: 0 };
            if (!company.portfolio) {
                company.portfolio = {
                    stock_index: 0,
                    bond_index: 0,
                    gold: 0,
                    bitcoin: 0,
                    real_estate: 0,
                    player_companies: new Map()
                };
            }
            // Mark-to-market holdings count toward net worth for the delisting waiver; operating cash stays thin.
            company.portfolio.stock_index = 5_000_000;

            updateCompany(company, state);

            expect(company.status).toBe('active');
            expect(company.sharePrice).toBeGreaterThan(0);
        } finally {
            vi.restoreAllMocks();
        }
    });

    it('declares fiat share-price bankruptcy below $0.01 when debt is heavy', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.5);
        try {
            const config = minimalConfig({ startDate: new Date('2030-01-01') });
            const state = createInitialGameState(config, minimalSetup(), 'player-1');
            const company = Array.from(state.companies.values())[0];
            state.currentDate = new Date('2030-01-10');
            state.macro.monetaryStandard = 'fiat';

            company.valuation = 80_000;
            company.trailingAnnualRevenue = 1;
            company.sharesOutstanding = 10_000_000;
            company.cash = 0;
            // Heavy debt fails the fundamentals waiver (debt light check).
            company.totalDebt = 50_000;
            company.humanEmployees = 0;
            company.aiEmployees = { assistants: 0, workers: 0, managers: 0, executives: 0 };
            if (!company.portfolio) {
                company.portfolio = {
                    stock_index: 0,
                    bond_index: 0,
                    gold: 0,
                    bitcoin: 0,
                    real_estate: 0,
                    player_companies: new Map()
                };
            }

            updateCompany(company, state);

            expect(company.status).toBe('bankrupt');
            expect(company.sharePrice).toBe(0);
        } finally {
            vi.restoreAllMocks();
        }
    });
});
