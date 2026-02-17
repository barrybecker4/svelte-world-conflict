import { describe, it, expect } from 'vitest';
import type { Company, MacroState } from '$lib/game/types';
import { createEmptyPortfolio, executeImmediateAssetTrade } from '$lib/game/investments';
import { EXTERNAL_BTC_HOLDING_FRACTION, BTC_AVAILABLE_SUPPLY } from '$lib/game/constants/gameConstants';

function makeCompany(overrides: Partial<Company>): Company {
    const portfolio = createEmptyPortfolio();
    return {
        id: 'c1',
        name: 'Test Co',
        founderId: 'p1',
        industry: 'ai_ml',
        location: 'san_francisco',
        status: 'active',
        cash: 1e15,
        creditLine: 0,
        creditUsed: 0,
        totalDebt: 0,
        dailyRevenue: 0,
        dailyCosts: { payroll: 0, aiServices: 0, infrastructure: 0, debtService: 0, rdSpend: 0, marketingSpend: 0, lobbyingSpend: 0, total: 0 },
        weeklyRevenue: 0,
        trailingAnnualRevenue: 1e6,
        revenueGrowthRate: 0,
        valuation: 5e6,
        valuationAtStartOfYear: 5e6,
        sharesOutstanding: 1_000_000,
        sharePrice: 5,
        profitMargin: 0,
        netWorth: 6e6,
        marketShare: 0.01,
        productQuality: 50,
        brandStrength: 50,
        humanEmployees: 10,
        aiEmployees: { assistants: 0, workers: 0, managers: 0, executives: 0 },
        humanWorkforce: { count: 10, averageSalary: 100_000, morale: 70, productivity: 1, attritionRate: 0.02 },
        weeklyBudget: { rdPercent: 20, marketingPercent: 15, lobbyingPercent: 5, engineeringPercent: 0, manufacturingPercent: 0, reservePercent: 0, aiPayrollPercent: 0, hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 }, investmentOrders: [], loanRequest: 0, loanRepayment: 0 },
        weeklyBudgetRemaining: 100_000,
        portfolio,
        techState: { cumulativeRDSpend: 0, rdEfficiency: 1, milestoneProgress: new Map(), unlockedMilestones: [], firstMoverBonuses: new Map(), rdFocus: null, unlockedPatents: [], patentProgress: new Map() },
        humanityMetrics: { techAcceleration: 0, jobsCreatedNet: 0, ubiContributions: 0, carbonNeutrality: 0 },
        ...overrides,
    } as Company;
}

function makeMacro(overrides: Partial<MacroState>): MacroState {
    const supply = BTC_AVAILABLE_SUPPLY;
    const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
    return {
        btcCirculatingSupply: supply,
        assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50_000, realEstate: 300_000 },
        ...overrides,
    } as MacroState;
}

describe('investments - Bitcoin supply cap', () => {
    it('rejects buy when supply exhausted', () => {
        const supply = BTC_AVAILABLE_SUPPLY;
        const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const company = makeCompany({
            cash: 1e15,
            portfolio: { ...createEmptyPortfolio(), bitcoin: 0 },
        });
        const otherCompany = makeCompany({
            id: 'c2',
            founderId: 'p2',
            cash: 0,
            portfolio: { ...createEmptyPortfolio(), bitcoin: maxGameHoldings },
        });
        const companies = new Map<string, Company>([
            [company.id, company],
            [otherCompany.id, otherCompany],
        ]);
        const macro = makeMacro({ btcCirculatingSupply: supply });

        const result = executeImmediateAssetTrade(company, 'buy', 'bitcoin', 1e9, macro, companies);
        expect(result.success).toBe(false);
        expect(result.error).toContain('No Bitcoin available');
    });

    it('partial fill when available supply less than requested', () => {
        const supply = BTC_AVAILABLE_SUPPLY;
        const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const available = 100; // Only 100 BTC left
        const company = makeCompany({
            cash: 1e15,
            portfolio: { ...createEmptyPortfolio(), bitcoin: 0 },
        });
        const otherCompany = makeCompany({
            id: 'c2',
            founderId: 'p2',
            portfolio: { ...createEmptyPortfolio(), bitcoin: maxGameHoldings - available },
        });
        const companies = new Map<string, Company>([
            [company.id, company],
            [otherCompany.id, otherCompany],
        ]);
        const macro = makeMacro({});
        const btcPrice = macro.assetPrices.bitcoin;
        const initialCash = company.cash;

        // Request $100M worth (~2000 BTC at 50k) but only 100 available
        const result = executeImmediateAssetTrade(company, 'buy', 'bitcoin', 100_000_000, macro, companies);
        expect(result.success).toBe(true);
        expect(company.portfolio.bitcoin).toBe(100);
        expect(company.cash).toBe(initialCash - 100 * btcPrice);
    });

    it('allows buy when supply available', () => {
        const company = makeCompany({ cash: 1e15 });
        const companies = new Map<string, Company>([[company.id, company]]);
        const macro = makeMacro({});
        const btcPrice = macro.assetPrices.bitcoin;
        const buyAmount = 1_000_000; // $1M
        const expectedQty = buyAmount / btcPrice;

        const result = executeImmediateAssetTrade(company, 'buy', 'bitcoin', buyAmount, macro, companies);
        expect(result.success).toBe(true);
        expect(company.portfolio.bitcoin).toBe(expectedQty);
        expect(company.cash).toBe(1e15 - buyAmount);
    });
});
