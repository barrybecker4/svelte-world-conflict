import { describe, it, expect } from 'vitest';
import type { Company, MacroState } from '#lib/game/types.js';
import { createEmptyPortfolio } from '#lib/game/market/investments/portfolio.js';
import { BTC_AVAILABLE_SUPPLY } from '#lib/game/constants/gameConstants.js';
import { buildPortfolioPieChartData, PORTFOLIO_PIE_DUST } from '../portfolioPieChartData';

function fiatMacro(): MacroState {
    return {
        btcCirculatingSupply: BTC_AVAILABLE_SUPPLY,
        monetaryStandard: 'fiat',
        assetPrices: { stockIndex: 100, bondIndex: 50, gold: 2000, bitcoin: 60_000, realEstate: 300_000 }
    } as MacroState;
}

function btcMacro(): MacroState {
    return {
        btcCirculatingSupply: BTC_AVAILABLE_SUPPLY,
        monetaryStandard: 'bitcoin',
        assetPrices: { stockIndex: 0.002, bondIndex: 0, gold: 0.05, bitcoin: 1, realEstate: 3 }
    } as MacroState;
}

function baseCompany(overrides: Partial<Company> = {}): Company {
    const { portfolio: pOverride, ...rest } = overrides;
    const portfolio = pOverride ?? createEmptyPortfolio();
    return {
        id: 'c1',
        name: 'Co',
        founderId: 'f1',
        industry: 'software',
        location: 'us',
        status: 'active',
        cash: 0,
        creditLine: 0,
        creditUsed: 0,
        totalDebt: 0,
        dailyRevenue: 0,
        dailyCosts: {} as Company['dailyCosts'],
        weeklyRevenue: 0,
        trailingAnnualRevenue: 0,
        revenueGrowthRate: 0,
        valuation: 0,
        valuationAtStartOfYear: 0,
        sharesOutstanding: 1_000_000,
        sharePrice: 10,
        profitMargin: 0,
        netWorth: 0,
        marketShare: 0,
        productQuality: 0,
        brandStrength: 0,
        humanEmployees: 0,
        aiEmployees: {} as Company['aiEmployees'],
        humanWorkforce: {} as Company['humanWorkforce'],
        weeklyBudget: {} as Company['weeklyBudget'],
        weeklyBudgetRemaining: 0,
        portfolio,
        techState: {} as Company['techState'],
        humanityMetrics: {} as Company['humanityMetrics'],
        timeVote: 0,
        ...rest
    } as Company;
}

describe('buildPortfolioPieChartData', () => {
    it('fiat: dollar-equivalent slices and 50/50 cash vs stock when equal USD values', () => {
        const macro = fiatMacro();
        const company = baseCompany({
            cash: 1000,
            portfolio: { ...createEmptyPortfolio(), stock_index: 10 }
        });
        const r = buildPortfolioPieChartData(company, macro);
        expect(r.labels).toContain('Cash');
        expect(r.labels).toContain('Stock index');
        expect(r.total).toBeCloseTo(2000, 6);
        const cashIdx = r.labels.indexOf('Cash');
        const stockIdx = r.labels.indexOf('Stock index');
        expect(r.data[cashIdx]).toBe(1000);
        expect(r.data[stockIdx]).toBe(1000);
    });

    it('fiat: includes bond and bitcoin slices when non-zero', () => {
        const macro = fiatMacro();
        const company = baseCompany({
            cash: 0,
            portfolio: {
                ...createEmptyPortfolio(),
                bond_index: 2,
                bitcoin: 0.5
            }
        });
        const r = buildPortfolioPieChartData(company, macro);
        expect(r.labels).toContain('Bond index');
        expect(r.labels).toContain('Bitcoin');
        const bi = r.labels.indexOf('Bond index');
        const btc = r.labels.indexOf('Bitcoin');
        expect(r.data[bi]).toBeCloseTo(2 * 50, 6);
        expect(r.data[btc]).toBeCloseTo(0.5 * 60_000, 6);
    });

    it('bitcoin standard: values in BTC (cash and qty×price)', () => {
        const macro = btcMacro();
        const company = baseCompany({
            cash: 2,
            portfolio: { ...createEmptyPortfolio(), stock_index: 100 }
        });
        const r = buildPortfolioPieChartData(company, macro);
        expect(r.labels).not.toContain('Bond index');
        expect(r.labels).not.toContain('Bitcoin');
        const cashIdx = r.labels.indexOf('Cash');
        const stockIdx = r.labels.indexOf('Stock index');
        expect(r.data[cashIdx]).toBe(2);
        expect(r.data[stockIdx]).toBeCloseTo(100 * 0.002, 9);
    });

    it('aggregates company stakes in USD under fiat', () => {
        const macro = fiatMacro();
        const holder = baseCompany({
            cash: 0,
            portfolio: createEmptyPortfolio()
        });
        const target = baseCompany({
            id: 'c2',
            founderId: 'founder-b',
            name: 'Target',
            sharePrice: 4,
            portfolio: createEmptyPortfolio()
        });
        holder.portfolio.player_companies = new Map([['founder-b', 250]]);
        const companies = new Map([
            [holder.id, holder],
            [target.id, target]
        ]);
        const r = buildPortfolioPieChartData(holder, macro, { companies });
        expect(r.labels).toContain('Company stakes');
        const i = r.labels.indexOf('Company stakes');
        expect(r.data[i]).toBe(250 * 4);
    });

    it('respects includeCash: false', () => {
        const macro = fiatMacro();
        const company = baseCompany({ cash: 999, portfolio: { ...createEmptyPortfolio(), stock_index: 1 } });
        const r = buildPortfolioPieChartData(company, macro, { includeCash: false });
        expect(r.labels).not.toContain('Cash');
    });

    it('returns empty series when all holdings are dust', () => {
        const macro = fiatMacro();
        const company = baseCompany({
            cash: PORTFOLIO_PIE_DUST / 10,
            portfolio: createEmptyPortfolio()
        });
        const r = buildPortfolioPieChartData(company, macro);
        expect(r.labels.length).toBe(0);
        expect(r.total).toBe(0);
    });
});
