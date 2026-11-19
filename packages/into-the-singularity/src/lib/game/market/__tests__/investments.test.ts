import { describe, it, expect } from 'vitest';
import type { Company, MacroState } from '#lib/game/types.js';
import {
    createEmptyPortfolio,
    executeImmediateAssetTrade,
    executeImmediateStakeSell,
    calculatePortfolioValue,
    processInvestmentOrders
} from '../investments';
import {
    EXTERNAL_BTC_HOLDING_FRACTION,
    BTC_AVAILABLE_SUPPLY,
    BTC_SCARCITY_BASE_MULTIPLIER,
    LARGE_BTC_TRADE_THRESHOLD,
    BTC_TRADE_IMPACT_PER_THRESHOLD,
    BTC_MAX_TRADE_IMPACT,
    BTC_PRE_TRADE_IMPACT_FRACTION,
    BTC_TRADE_FEE_RATE,
    BTC_BUY_EXECUTION_BATCH_BTC
} from '#lib/game/constants/gameConstants.js';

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
        humanWorkforce: { count: 10, averageSalary: 100_000 },
        weeklyBudget: {
            rdPercent: 20,
            marketingPercent: 15,
            engineeringPercent: 0,
            manufacturingPercent: 0,
            aiPayrollPercent: 0,
            hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
            investmentOrders: []
        },
        weeklyBudgetRemaining: 100_000,
        portfolio,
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
        ...overrides
    } as Company;
}

function makeMacro(overrides: Partial<MacroState>): MacroState {
    const supply = BTC_AVAILABLE_SUPPLY;
    const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
    return {
        btcCirculatingSupply: supply,
        assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50_000, realEstate: 300_000 },
        ...overrides
    } as MacroState;
}

describe('investments - Bitcoin supply cap', () => {
    it('buy cash reconciliation spends exactly requested amount when order is fillable', () => {
        const company = makeCompany({
            cash: 2_000_000,
            portfolio: { ...createEmptyPortfolio(), bitcoin: 0 }
        });
        const companies = new Map<string, Company>([[company.id, company]]);
        const macro = makeMacro({
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50_000, realEstate: 300_000 }
        });
        const buyAmount = 125_000;
        const startingCash = company.cash;

        const result = executeImmediateAssetTrade(company, 'buy', 'bitcoin', buyAmount, macro, companies);

        expect(result.success).toBe(true);
        expect(startingCash - company.cash).toBeCloseTo(buyAmount, 8);
    });

    it('large BTC buy runs multiple slice iterations and still spends the full order amount', () => {
        const company = makeCompany({
            cash: 12_000_000_000,
            portfolio: { ...createEmptyPortfolio(), bitcoin: 0 }
        });
        const companies = new Map<string, Company>([[company.id, company]]);
        const macro = makeMacro({
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50_000, realEstate: 300_000 }
        });
        const buyAmount = 10_000_000_000;
        const startingCash = company.cash;

        const result = executeImmediateAssetTrade(company, 'buy', 'bitcoin', buyAmount, macro, companies);

        expect(result.success).toBe(true);
        expect(startingCash - company.cash).toBeCloseTo(buyAmount, 4);
        expect(company.portfolio.bitcoin).toBeGreaterThan(BTC_BUY_EXECUTION_BATCH_BTC);
    });

    it('when allocable supply exhausted, buys 1 BTC at astronomical price (trickle fill)', () => {
        const supply = BTC_AVAILABLE_SUPPLY;
        const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const company = makeCompany({
            cash: 1e15,
            portfolio: { ...createEmptyPortfolio(), bitcoin: 0 }
        });
        const otherCompany = makeCompany({
            id: 'c2',
            founderId: 'p2',
            cash: 0,
            portfolio: { ...createEmptyPortfolio(), bitcoin: maxGameHoldings }
        });
        const companies = new Map<string, Company>([
            [company.id, company],
            [otherCompany.id, otherCompany]
        ]);
        const macro = makeMacro({ btcCirculatingSupply: supply });
        const spendAmount = 1e9;
        const startingCash = company.cash;

        const result = executeImmediateAssetTrade(company, 'buy', 'bitcoin', spendAmount, macro, companies);
        expect(result.success).toBe(true);
        expect(company.portfolio.bitcoin).toBe(1);
        expect(company.cash).toBe(1e15 - spendAmount);
        expect(startingCash - company.cash).toBe(spendAmount);
        expect(macro.assetPrices.bitcoin).toBe(spendAmount * (1 - BTC_TRADE_FEE_RATE));
    });

    it('partial fill when available supply less than requested', () => {
        const supply = BTC_AVAILABLE_SUPPLY;
        const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const available = 100;
        const company = makeCompany({
            cash: 1e15,
            portfolio: { ...createEmptyPortfolio(), bitcoin: 0 }
        });
        const otherCompany = makeCompany({
            id: 'c2',
            founderId: 'p2',
            portfolio: { ...createEmptyPortfolio(), bitcoin: maxGameHoldings - available }
        });
        const companies = new Map<string, Company>([
            [company.id, company],
            [otherCompany.id, otherCompany]
        ]);
        const macro = makeMacro({});
        const initialCash = company.cash;

        const buyAmount = 100_000_000;
        const result = executeImmediateAssetTrade(company, 'buy', 'bitcoin', buyAmount, macro, companies);
        expect(result.success).toBe(true);
        const qty = company.portfolio.bitcoin;
        expect(qty).toBeGreaterThan(0);
        expect(qty).toBeLessThanOrEqual(available);
        expect(company.cash).toBeLessThan(initialCash);
        expect(initialCash - company.cash).toBeLessThanOrEqual(buyAmount);
    });

    it('allows buy when supply available', () => {
        const company = makeCompany({ cash: 1e15 });
        const companies = new Map<string, Company>([[company.id, company]]);
        const macro = makeMacro({});
        const buyAmount = 1_000_000; // $1M
        const spendAfterFee = buyAmount * (1 - BTC_TRADE_FEE_RATE);

        const result = executeImmediateAssetTrade(company, 'buy', 'bitcoin', buyAmount, macro, companies);
        expect(result.success).toBe(true);
        expect(company.portfolio.bitcoin * (result.executedPrice ?? 0)).toBeCloseTo(spendAfterFee, 4);
        expect(company.cash).toBe(1e15 - buyAmount);
    });
});

describe('investments - Bitcoin transaction fee', () => {
    it('sell deducts 0.5% fee from proceeds', () => {
        const btcPrice = 50_000;
        const quantity = 100;
        const company = makeCompany({
            cash: 0,
            portfolio: { ...createEmptyPortfolio(), bitcoin: quantity }
        });
        const companies = new Map<string, Company>([[company.id, company]]);
        const macro = makeMacro({
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: btcPrice, realEstate: 300_000 }
        });

        const result = executeImmediateAssetTrade(company, 'sell', 'bitcoin', quantity, macro, companies);
        expect(result.success).toBe(true);
        const expectedProceeds = quantity * btcPrice * (1 - BTC_TRADE_FEE_RATE);
        expect(company.cash).toBeCloseTo(expectedProceeds, 0);
    });
});

describe('investments - large Bitcoin trade price impact', () => {
    it('large buy pushes price up', () => {
        const btcPrice = 50_000;
        const company = makeCompany({ cash: 1e15 });
        const companies = new Map<string, Company>([[company.id, company]]);
        const macro = makeMacro({
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: btcPrice, realEstate: 300_000 }
        });

        // Buy 1.5 * threshold BTC; full impact = 1.5 * BTC_TRADE_IMPACT_PER_THRESHOLD; 50% is post-trade
        const buyAmount = LARGE_BTC_TRADE_THRESHOLD * 1.5 * btcPrice;
        const result = executeImmediateAssetTrade(company, 'buy', 'bitcoin', buyAmount, macro, companies);

        expect(result.success).toBe(true);
        expect(macro.assetPrices.bitcoin).toBeGreaterThan(btcPrice);
        const fullImpact = 1.5 * BTC_TRADE_IMPACT_PER_THRESHOLD;
        const postImpact = fullImpact * (1 - BTC_PRE_TRADE_IMPACT_FRACTION);
        const expectedPrice = btcPrice * (1 + postImpact);
        expect(macro.assetPrices.bitcoin).toBeGreaterThanOrEqual(expectedPrice * 0.995);
        expect(macro.assetPrices.bitcoin).toBeLessThanOrEqual(expectedPrice * 1.12);
    });

    it('large sell pushes price down', () => {
        const btcPrice = 50_000;
        const company = makeCompany({
            cash: 0,
            portfolio: { ...createEmptyPortfolio(), bitcoin: 20_000 }
        });
        const companies = new Map<string, Company>([[company.id, company]]);
        const macro = makeMacro({
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: btcPrice, realEstate: 300_000 }
        });

        // Sell 12,000 BTC; full impact capped at BTC_MAX_TRADE_IMPACT; 50% is post-trade
        const sellQuantity = 12_000;
        const result = executeImmediateAssetTrade(company, 'sell', 'bitcoin', sellQuantity, macro, companies);

        expect(result.success).toBe(true);
        expect(macro.assetPrices.bitcoin).toBeLessThan(btcPrice);
        const rawImpact =
            (sellQuantity / LARGE_BTC_TRADE_THRESHOLD) * BTC_TRADE_IMPACT_PER_THRESHOLD * 1; /* no utilization boost */
        const fullImpact = Math.min(rawImpact, BTC_MAX_TRADE_IMPACT);
        const postImpact = fullImpact * (1 - BTC_PRE_TRADE_IMPACT_FRACTION);
        expect(macro.assetPrices.bitcoin).toBeCloseTo(btcPrice * (1 - postImpact), 0);
    });

    it('small trade does not move price', () => {
        const btcPrice = 50_000;
        const company = makeCompany({ cash: 1e15 });
        const companies = new Map<string, Company>([[company.id, company]]);
        const macro = makeMacro({
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: btcPrice, realEstate: 300_000 }
        });

        // Buy 500 BTC (= $25M) - below LARGE_BTC_TRADE_THRESHOLD
        const buyAmount = 500 * btcPrice;
        executeImmediateAssetTrade(company, 'buy', 'bitcoin', buyAmount, macro, companies);

        expect(macro.assetPrices.bitcoin).toBe(btcPrice);
    });
});

describe('investments - executeImmediateAssetTrade validation', () => {
    it('rejects invalid asset', () => {
        const company = makeCompany({ cash: 1e15 });
        const companies = new Map<string, Company>([[company.id, company]]);
        const macro = makeMacro({});
        const result = executeImmediateAssetTrade(company, 'buy', 'invalid_asset', 1000, macro, companies);
        expect(result.success).toBe(false);
        expect(result.error).toBe('Invalid asset');
        expect(result.reason).toBe('invalid_asset');
    });

    it('rejects invalid amount', () => {
        const company = makeCompany({ cash: 1e15 });
        const companies = new Map<string, Company>([[company.id, company]]);
        const macro = makeMacro({});
        const result = executeImmediateAssetTrade(company, 'buy', 'bitcoin', 0, macro, companies);
        expect(result.success).toBe(false);
        expect(result.error).toBe('Invalid amount');
        expect(result.reason).toBe('invalid_amount');
    });

    it('rejects bitcoin buy under bitcoin standard', () => {
        const company = makeCompany({ cash: 1e15 });
        const companies = new Map<string, Company>([[company.id, company]]);
        const macro = makeMacro({ monetaryStandard: 'bitcoin' });
        const result = executeImmediateAssetTrade(company, 'buy', 'bitcoin', 1_000_000, macro, companies);
        expect(result.success).toBe(false);
        expect(result.error).toBe('Cannot buy bitcoin under bitcoin standard');
        expect(result.reason).toBe('bitcoin_standard_buy_blocked');
    });

    it('rejects bitcoin sell under bitcoin standard', () => {
        const company = makeCompany({
            cash: 0,
            portfolio: { ...createEmptyPortfolio(), bitcoin: 10_000 }
        });
        const companies = new Map<string, Company>([[company.id, company]]);
        const macro = makeMacro({ monetaryStandard: 'bitcoin' });
        const result = executeImmediateAssetTrade(company, 'sell', 'bitcoin', 1_000, macro, companies);
        expect(result.success).toBe(false);
        expect(result.error).toBe('Cannot sell bitcoin under bitcoin standard');
        expect(result.reason).toBe('bitcoin_standard_sell_blocked');
    });

    it('rejects bond buy under bitcoin standard', () => {
        const company = makeCompany({ cash: 1e15 });
        const companies = new Map<string, Company>([[company.id, company]]);
        const macro = makeMacro({ monetaryStandard: 'bitcoin' });
        const result = executeImmediateAssetTrade(company, 'buy', 'bond_index', 1_000, macro, companies);
        expect(result.success).toBe(false);
        expect(result.error).toBe('Bonds are not tradable under Bitcoin standard');
        expect(result.reason).toBe('bonds_bitcoin_standard_blocked');
    });

    it('rejects bond sell under bitcoin standard', () => {
        const company = makeCompany({
            cash: 0,
            portfolio: { ...createEmptyPortfolio(), bond_index: 10_000 }
        });
        const companies = new Map<string, Company>([[company.id, company]]);
        const macro = makeMacro({ monetaryStandard: 'bitcoin' });
        const result = executeImmediateAssetTrade(company, 'sell', 'bond_index', 1_000, macro, companies);
        expect(result.success).toBe(false);
        expect(result.error).toBe('Bonds are not tradable under Bitcoin standard');
        expect(result.reason).toBe('bonds_bitcoin_standard_blocked');
    });

    it('rejects insufficient cash on buy', () => {
        const company = makeCompany({ cash: 0 });
        const companies = new Map<string, Company>([[company.id, company]]);
        const macro = makeMacro({});
        const result = executeImmediateAssetTrade(company, 'buy', 'bitcoin', 1_000_000, macro, companies);
        expect(result.success).toBe(false);
        expect(result.error).toBe('Insufficient cash');
        expect(result.reason).toBe('insufficient_cash');
    });

    it('rejects insufficient holdings on sell', () => {
        const company = makeCompany({
            cash: 0,
            portfolio: { ...createEmptyPortfolio(), bitcoin: 1 }
        });
        const companies = new Map<string, Company>([[company.id, company]]);
        const macro = makeMacro({});
        const result = executeImmediateAssetTrade(company, 'sell', 'bitcoin', 100, macro, companies);
        expect(result.success).toBe(false);
        expect(result.error).toContain('Insufficient');
        expect(result.reason).toBe('insufficient_holdings');
    });
});

describe('investments - executeImmediateStakeSell', () => {
    it('sells stake for share price and updates portfolio', () => {
        const seller = makeCompany({
            id: 'seller',
            founderId: 'p-seller',
            cash: 1_000,
            portfolio: {
                ...createEmptyPortfolio(),
                player_companies: new Map([['p-target', 400]])
            }
        });
        const target = makeCompany({
            id: 'target-co',
            founderId: 'p-target',
            sharePrice: 12,
            status: 'active'
        });
        const companies = new Map<string, Company>([
            [seller.id, seller],
            [target.id, target]
        ]);
        const macro = makeMacro({});
        const result = executeImmediateStakeSell(seller, 'p-target', 100, macro, companies);
        expect(result.success).toBe(true);
        expect(seller.portfolio.player_companies.get('p-target')).toBe(300);
        expect(seller.cash).toBe(1_000 + 100 * 12);
    });

    it('rejects inactive target', () => {
        const seller = makeCompany({
            id: 'seller',
            founderId: 'p-seller',
            portfolio: {
                ...createEmptyPortfolio(),
                player_companies: new Map([['p-target', 100]])
            }
        });
        const target = makeCompany({
            id: 'target-co',
            founderId: 'p-target',
            status: 'bankrupt'
        });
        const companies = new Map<string, Company>([
            [seller.id, seller],
            [target.id, target]
        ]);
        const result = executeImmediateStakeSell(seller, 'p-target', 50, makeMacro({}), companies);
        expect(result.success).toBe(false);
        expect(result.reason).toBe('target_inactive');
    });

    it('rejects unknown founder', () => {
        const seller = makeCompany({
            portfolio: {
                ...createEmptyPortfolio(),
                player_companies: new Map([['p-target', 10]])
            }
        });
        const companies = new Map<string, Company>([[seller.id, seller]]);
        const result = executeImmediateStakeSell(seller, 'p-missing', 5, makeMacro({}), companies);
        expect(result.success).toBe(false);
        expect(result.reason).toBe('target_not_found');
    });

    it('rejects insufficient shares', () => {
        const seller = makeCompany({
            portfolio: {
                ...createEmptyPortfolio(),
                player_companies: new Map([['p-target', 20]])
            }
        });
        const target = makeCompany({
            id: 't',
            founderId: 'p-target',
            status: 'active'
        });
        const companies = new Map<string, Company>([
            [seller.id, seller],
            [target.id, target]
        ]);
        const result = executeImmediateStakeSell(seller, 'p-target', 50, makeMacro({}), companies);
        expect(result.success).toBe(false);
        expect(result.reason).toBe('insufficient_shares');
    });
});

describe('investments - calculatePortfolioValue', () => {
    it('sums tradable assets at current prices', () => {
        const portfolio = createEmptyPortfolio();
        portfolio.stock_index = 100;
        portfolio.bitcoin = 2;
        const company = makeCompany({ portfolio });
        const companies = new Map<string, Company>([[company.id, company]]);
        const macro = makeMacro({
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50_000, realEstate: 300_000 }
        });
        const value = calculatePortfolioValue(portfolio, macro, companies);
        expect(value).toBe(100 * 100 + 2 * 50_000);
    });

    it('includes player company shares', () => {
        const portfolio = createEmptyPortfolio();
        portfolio.player_companies.set('p2', 1000);
        const company = makeCompany({ portfolio });
        const other = makeCompany({
            id: 'c2',
            founderId: 'p2',
            sharePrice: 10
        });
        const companies = new Map<string, Company>([
            [company.id, company],
            [other.id, other]
        ]);
        const macro = makeMacro({});
        const value = calculatePortfolioValue(portfolio, macro, companies);
        expect(value).toBe(1000 * 10);
    });

    it('under Bitcoin standard ignores portfolio.bitcoin (merged into cash at transition)', () => {
        const portfolio = createEmptyPortfolio();
        portfolio.bitcoin = 1e6;
        const company = makeCompany({ portfolio });
        const companies = new Map<string, Company>([[company.id, company]]);
        const macro = makeMacro({
            monetaryStandard: 'bitcoin',
            globalGdp: 1e15,
            btcCirculatingSupply: BTC_AVAILABLE_SUPPLY
        });
        const value = calculatePortfolioValue(portfolio, macro, companies);
        expect(value).toBe(0);
    });
});

describe('investments - processInvestmentOrders', () => {
    it('executes market orders and removes them', () => {
        const company = makeCompany({
            cash: 1_000_000,
            portfolio: createEmptyPortfolio(),
            weeklyBudget: {
                rdPercent: 0,
                marketingPercent: 0,
                engineeringPercent: 0,
                manufacturingPercent: 0,
                aiPayrollPercent: 0,
                hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
                investmentOrders: [{ asset: 'bitcoin', type: 'market', side: 'buy', amount: 50_000 }]
            }
        });
        const companies = new Map<string, Company>([[company.id, company]]);
        const macro = makeMacro({});
        const initialOrders = company.weeklyBudget.investmentOrders.length;
        processInvestmentOrders(company, macro, companies);
        expect(company.weeklyBudget.investmentOrders.length).toBe(0);
        expect(company.portfolio.bitcoin).toBeGreaterThan(0);
    });

    it('executes limit order when price crosses', () => {
        const company = makeCompany({
            cash: 1_000_000,
            portfolio: createEmptyPortfolio(),
            weeklyBudget: {
                rdPercent: 0,
                marketingPercent: 0,
                engineeringPercent: 0,
                manufacturingPercent: 0,
                aiPayrollPercent: 0,
                hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
                investmentOrders: [
                    { asset: 'bitcoin', type: 'limit', side: 'buy', amount: 50_000, limitPrice: 100_000 }
                ]
            }
        });
        const companies = new Map<string, Company>([[company.id, company]]);
        const macro = makeMacro({
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50_000, realEstate: 300_000 }
        });
        processInvestmentOrders(company, macro, companies);
        expect(company.weeklyBudget.investmentOrders.length).toBe(0);
        expect(company.portfolio.bitcoin).toBeGreaterThan(0);
    });

    it('executes limit sell when currentPrice >= limitPrice', () => {
        const btcPrice = 50_000;
        const company = makeCompany({
            cash: 0,
            portfolio: { ...createEmptyPortfolio(), bitcoin: 10 },
            weeklyBudget: {
                rdPercent: 0,
                marketingPercent: 0,
                engineeringPercent: 0,
                manufacturingPercent: 0,
                aiPayrollPercent: 0,
                hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
                investmentOrders: [{ asset: 'bitcoin', type: 'limit', side: 'sell', amount: 5, limitPrice: 40_000 }]
            }
        });
        const companies = new Map<string, Company>([[company.id, company]]);
        const macro = makeMacro({
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: btcPrice, realEstate: 300_000 }
        });
        processInvestmentOrders(company, macro, companies);
        expect(company.weeklyBudget.investmentOrders.length).toBe(0);
        expect(company.portfolio.bitcoin).toBe(5);
    });

    it('leaves market order in list when execution fails', () => {
        const order = { asset: 'bitcoin' as const, type: 'market' as const, side: 'buy' as const, amount: 50_000 };
        const company = makeCompany({
            cash: 0,
            portfolio: createEmptyPortfolio(),
            weeklyBudget: {
                rdPercent: 0,
                marketingPercent: 0,
                engineeringPercent: 0,
                manufacturingPercent: 0,
                aiPayrollPercent: 0,
                hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
                investmentOrders: [order]
            }
        });
        const companies = new Map<string, Company>([[company.id, company]]);
        const macro = makeMacro({});
        processInvestmentOrders(company, macro, companies);
        expect(company.weeklyBudget.investmentOrders).toHaveLength(1);
        expect(company.weeklyBudget.investmentOrders[0]).toBe(order);
    });

    it('blocks bitcoin market buy under bitcoin standard (no BTC cash drain)', () => {
        const order = { asset: 'bitcoin' as const, type: 'market' as const, side: 'buy' as const, amount: 10_000 };
        const company = makeCompany({
            cash: 100_000,
            portfolio: createEmptyPortfolio(),
            weeklyBudget: {
                rdPercent: 0,
                marketingPercent: 0,
                engineeringPercent: 0,
                manufacturingPercent: 0,
                aiPayrollPercent: 0,
                hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
                investmentOrders: [order]
            }
        });
        const companies = new Map<string, Company>([[company.id, company]]);
        const macro = makeMacro({ monetaryStandard: 'bitcoin' });
        processInvestmentOrders(company, macro, companies);
        expect(company.cash).toBe(100_000);
        expect(company.portfolio.bitcoin).toBe(0);
        expect(company.weeklyBudget.investmentOrders).toHaveLength(1);
    });

    it('keeps second queue slot when same order object fails on second execution', () => {
        const order = { asset: 'gold' as const, type: 'market' as const, side: 'buy' as const, amount: 500_000 };
        const company = makeCompany({
            cash: 500_000,
            portfolio: createEmptyPortfolio(),
            weeklyBudget: {
                rdPercent: 0,
                marketingPercent: 0,
                engineeringPercent: 0,
                manufacturingPercent: 0,
                aiPayrollPercent: 0,
                hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
                investmentOrders: [order, order]
            }
        });
        const companies = new Map<string, Company>([[company.id, company]]);
        const macro = makeMacro({
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50_000, realEstate: 300_000 }
        });
        processInvestmentOrders(company, macro, companies);
        expect(company.weeklyBudget.investmentOrders).toHaveLength(1);
        expect(company.weeklyBudget.investmentOrders[0]).toBe(order);
        expect(company.cash).toBe(0);
    });
});
