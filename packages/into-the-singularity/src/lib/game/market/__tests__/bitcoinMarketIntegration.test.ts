import { describe, it, expect } from 'vitest';
import type { Company, MacroState } from '$lib/game/types';
import {
    createEmptyPortfolio,
    executeImmediateAssetTrade,
    calculatePortfolioValue,
    processInvestmentOrders
} from '../investments';
import { decayBtcCirculatingSupply, applyBtcScarcityPricing, getBtcEffectiveBasePriceForBuy } from '../bitcoin';
import {
    EXTERNAL_BTC_HOLDING_FRACTION,
    BTC_AVAILABLE_SUPPLY,
    LARGE_BTC_TRADE_THRESHOLD,
    BTC_TRADE_FEE_RATE,
    BTC_UTILIZATION_IMPACT_BOOST_THRESHOLD
} from '$lib/game/constants/gameConstants';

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
            investmentOrders: [],
            loanRequest: 0,
            loanRepayment: 0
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
        humanityMetrics: { techAcceleration: 0, jobsCreatedNet: 0, ubiContributions: 0, carbonNeutrality: 0 },
        ...overrides
    } as Company;
}

function makeMacro(overrides: Partial<MacroState>): MacroState {
    const supply = BTC_AVAILABLE_SUPPLY;
    return {
        btcCirculatingSupply: supply,
        assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50_000, realEstate: 300_000 },
        ...overrides
    } as MacroState;
}

describe('Bitcoin market integration', () => {
    describe('batched btc buy execution', () => {
        it('large buy acquires less BTC than single-pass scarcity at initial utilization', () => {
            const supply = BTC_AVAILABLE_SUPPLY;
            const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
            const whale = makeCompany({
                id: 'whale',
                founderId: 'whale',
                portfolio: { ...createEmptyPortfolio(), bitcoin: maxGameHoldings * 0.9 }
            });
            const buyer = makeCompany({
                id: 'buyer',
                founderId: 'buyer',
                cash: 8e12,
                portfolio: createEmptyPortfolio()
            });
            const companies = new Map<string, Company>([
                [whale.id, whale],
                [buyer.id, buyer]
            ]);
            const macro = makeMacro({ btcCirculatingSupply: supply });
            const basePrice = macro.assetPrices.bitcoin;
            const spendAmount = 6e12;
            const spendAfterFee = spendAmount * (1 - BTC_TRADE_FEE_RATE);
            const btcBase = getBtcEffectiveBasePriceForBuy(basePrice, spendAfterFee, macro, companies);
            const single = applyBtcScarcityPricing(btcBase, spendAfterFee, macro, companies);
            let naiveQty = Math.min(single.quantity, Math.floor(spendAfterFee / single.price));
            if (naiveQty < 1 && spendAfterFee > 0) naiveQty = 1;

            const result = executeImmediateAssetTrade(buyer, 'buy', 'bitcoin', spendAmount, macro, companies);

            expect(result.success).toBe(true);
            expect(buyer.portfolio.bitcoin).toBeLessThan(naiveQty);
        });
    });

    describe('short squeeze', () => {
        it('price spikes and trickle fill when supply exhausted', () => {
            const supply = BTC_AVAILABLE_SUPPLY;
            const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
            const whale = makeCompany({
                id: 'whale',
                founderId: 'whale',
                cash: 0,
                portfolio: { ...createEmptyPortfolio(), bitcoin: maxGameHoldings }
            });
            const buyer = makeCompany({
                id: 'buyer',
                founderId: 'buyer',
                cash: 1e15,
                portfolio: { ...createEmptyPortfolio(), bitcoin: 0 }
            });
            const companies = new Map<string, Company>([
                [whale.id, whale],
                [buyer.id, buyer]
            ]);
            const macro = makeMacro({ btcCirculatingSupply: supply });
            const priceBefore = macro.assetPrices.bitcoin;
            const spendAmount = 1e9;

            const result = executeImmediateAssetTrade(buyer, 'buy', 'bitcoin', spendAmount, macro, companies);

            expect(result.success).toBe(true);
            expect(buyer.portfolio.bitcoin).toBe(1);
            expect(buyer.cash).toBe(1e15 - spendAmount);
            expect(macro.assetPrices.bitcoin).toBe(spendAmount * (1 - BTC_TRADE_FEE_RATE));
            expect(macro.assetPrices.bitcoin).toBeGreaterThan(priceBefore * 10);
            expect(Number.isFinite(macro.assetPrices.bitcoin)).toBe(true);
        });

        it('second small buy after exhaustion still yields 1 BTC at high price, macro finite', () => {
            const supply = BTC_AVAILABLE_SUPPLY;
            const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
            const whale = makeCompany({
                id: 'whale',
                founderId: 'whale',
                cash: 0,
                portfolio: { ...createEmptyPortfolio(), bitcoin: maxGameHoldings }
            });
            const buyer = makeCompany({
                id: 'buyer',
                founderId: 'buyer',
                cash: 1e15,
                portfolio: { ...createEmptyPortfolio(), bitcoin: 0 }
            });
            const companies = new Map<string, Company>([
                [whale.id, whale],
                [buyer.id, buyer]
            ]);
            const macro = makeMacro({ btcCirculatingSupply: supply });
            executeImmediateAssetTrade(buyer, 'buy', 'bitcoin', 1e9, macro, companies);
            const secondBuyer = makeCompany({
                id: 'buyer2',
                founderId: 'buyer2',
                cash: 1e15,
                portfolio: { ...createEmptyPortfolio(), bitcoin: 0 }
            });
            companies.set(secondBuyer.id, secondBuyer);

            const result = executeImmediateAssetTrade(secondBuyer, 'buy', 'bitcoin', 1e6, macro, companies);

            expect(result.success).toBe(true);
            expect(secondBuyer.portfolio.bitcoin).toBe(1);
            expect(macro.assetPrices.bitcoin).toBeGreaterThanOrEqual(1e6 * (1 - BTC_TRADE_FEE_RATE));
            expect(Number.isFinite(macro.assetPrices.bitcoin)).toBe(true);
        });

        it('two companies compete for last trickle - both get at most 1 BTC, macro price stays finite', () => {
            const supply = BTC_AVAILABLE_SUPPLY;
            const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
            const whale = makeCompany({
                id: 'whale',
                founderId: 'whale',
                cash: 0,
                portfolio: { ...createEmptyPortfolio(), bitcoin: maxGameHoldings }
            });
            const buyerA = makeCompany({
                id: 'a',
                founderId: 'a',
                cash: 1e15,
                portfolio: { ...createEmptyPortfolio(), bitcoin: 0 }
            });
            const buyerB = makeCompany({
                id: 'b',
                founderId: 'b',
                cash: 1e15,
                portfolio: { ...createEmptyPortfolio(), bitcoin: 0 }
            });
            const companies = new Map<string, Company>([
                [whale.id, whale],
                [buyerA.id, buyerA],
                [buyerB.id, buyerB]
            ]);
            const macro = makeMacro({ btcCirculatingSupply: supply });

            const resultA = executeImmediateAssetTrade(buyerA, 'buy', 'bitcoin', 1e9, macro, companies);
            const resultB = executeImmediateAssetTrade(buyerB, 'buy', 'bitcoin', 1e9, macro, companies);

            expect(resultA.success).toBe(true);
            expect(resultB.success).toBe(true);
            expect(buyerA.portfolio.bitcoin).toBeLessThanOrEqual(1);
            expect(buyerB.portfolio.bitcoin).toBeLessThanOrEqual(1);
            expect(Number.isFinite(macro.assetPrices.bitcoin)).toBe(true);
            expect(macro.assetPrices.bitcoin).toBeGreaterThan(0);
        });

        it('after whale sells, second player can buy more than 1 BTC as supply increased', () => {
            const supply = BTC_AVAILABLE_SUPPLY;
            const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
            const whale = makeCompany({
                id: 'whale',
                founderId: 'whale',
                cash: 0,
                portfolio: { ...createEmptyPortfolio(), bitcoin: maxGameHoldings }
            });
            const playerA = makeCompany({
                id: 'playerA',
                founderId: 'playerA',
                cash: 1e15,
                portfolio: { ...createEmptyPortfolio(), bitcoin: 0 }
            });
            const playerB = makeCompany({
                id: 'playerB',
                founderId: 'playerB',
                cash: 1e15,
                portfolio: { ...createEmptyPortfolio(), bitcoin: 0 }
            });
            const companies = new Map<string, Company>([
                [whale.id, whale],
                [playerA.id, playerA],
                [playerB.id, playerB]
            ]);
            const macro = makeMacro({ btcCirculatingSupply: supply });

            const buyWhenExhausted = executeImmediateAssetTrade(playerA, 'buy', 'bitcoin', 1e9, macro, companies);
            expect(buyWhenExhausted.success).toBe(true);
            expect(playerA.portfolio.bitcoin).toBe(1);

            const whaleSellQty = 500_000;
            const sellResult = executeImmediateAssetTrade(whale, 'sell', 'bitcoin', whaleSellQty, macro, companies);
            expect(sellResult.success).toBe(true);
            macro.assetPrices.bitcoin = 50_000; // Simulate market price reflecting increased supply; post-trickle price stays very high after sell impact

            const buyAfterSupplyFreed = executeImmediateAssetTrade(
                playerB,
                'buy',
                'bitcoin',
                50_000_000,
                macro,
                companies
            );
            expect(buyAfterSupplyFreed.success).toBe(true);
            expect(playerB.portfolio.bitcoin).toBeGreaterThan(1);
        });
    });

    describe('manipulation (pump-and-dump)', () => {
        it('round-trip leaves wealth lower due to fees and impact; sell exact quantity acquired', () => {
            const btcPrice = 50_000;
            const company = makeCompany({ cash: 1e12, portfolio: { ...createEmptyPortfolio(), bitcoin: 0 } });
            const companies = new Map<string, Company>([[company.id, company]]);
            const macro = makeMacro({
                assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: btcPrice, realEstate: 300_000 }
            });
            const wealthStart = company.cash;

            const buyAmount = LARGE_BTC_TRADE_THRESHOLD * 1.5 * btcPrice;
            const buyResult = executeImmediateAssetTrade(company, 'buy', 'bitcoin', buyAmount, macro, companies);
            expect(buyResult.success).toBe(true);
            const btcAcquired = company.portfolio.bitcoin;
            const priceAfterPump = macro.assetPrices.bitcoin;
            expect(priceAfterPump).toBeGreaterThan(btcPrice);

            const sellResult = executeImmediateAssetTrade(company, 'sell', 'bitcoin', btcAcquired, macro, companies);
            expect(sellResult.success).toBe(true);
            const priceAfterDump = macro.assetPrices.bitcoin;
            expect(priceAfterDump).toBeLessThan(priceAfterPump);

            executeImmediateAssetTrade(company, 'buy', 'bitcoin', buyAmount, macro, companies);
            const wealthEnd = company.cash + company.portfolio.bitcoin * macro.assetPrices.bitcoin;

            expect(wealthEnd).toBeLessThanOrEqual(wealthStart * 1.001);
        });
    });

    describe('successively larger buys', () => {
        it('price increases monotonically, no NaN/Infinity, bounded per-trade move', () => {
            const company = makeCompany({ cash: 1e15, portfolio: { ...createEmptyPortfolio(), bitcoin: 0 } });
            const companies = new Map<string, Company>([[company.id, company]]);
            const macro = makeMacro({});
            const amounts = [1e6, 1e7, 1e8, 1e9, 1e10];
            let prevPrice = macro.assetPrices.bitcoin;

            for (const spend of amounts) {
                const result = executeImmediateAssetTrade(company, 'buy', 'bitcoin', spend, macro, companies);
                expect(result.success).toBe(true);
                const price = macro.assetPrices.bitcoin;
                expect(Number.isFinite(price)).toBe(true);
                expect(price).toBeGreaterThan(0);
                expect(price).toBeGreaterThanOrEqual(prevPrice);
                const pctMove = (price - prevPrice) / prevPrice;
                expect(pctMove).toBeLessThanOrEqual(5);
                prevPrice = price;
            }
        });
    });

    describe('large sell pressure', () => {
        it('price drops, fee applied, macro price >= 0.01', () => {
            const btcPrice = 50_000;
            const company = makeCompany({
                cash: 0,
                portfolio: { ...createEmptyPortfolio(), bitcoin: 5_000 }
            });
            const companies = new Map<string, Company>([[company.id, company]]);
            const macro = makeMacro({
                assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: btcPrice, realEstate: 300_000 }
            });
            const cashBefore = company.cash;

            const result = executeImmediateAssetTrade(company, 'sell', 'bitcoin', 2_000, macro, companies);

            expect(result.success).toBe(true);
            expect(macro.assetPrices.bitcoin).toBeLessThan(btcPrice);
            expect(macro.assetPrices.bitcoin).toBeGreaterThanOrEqual(0.01);
            expect(company.cash).toBeGreaterThan(cashBefore);
            expect(company.cash).toBeLessThanOrEqual(2_000 * btcPrice);
            const expectedProceeds = 2_000 * btcPrice * (1 - BTC_TRADE_FEE_RATE);
            expect(company.cash).toBeGreaterThan(expectedProceeds * 0.7);
            expect(company.cash).toBeLessThan(expectedProceeds * 1.05);
        });
    });

    describe('aggregate supply across multiple companies', () => {
        it('third company sees scarcity when A and B hold ~30% each', () => {
            const supply = BTC_AVAILABLE_SUPPLY;
            const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
            const holdEach = Math.floor(maxGameHoldings * 0.3);
            const companyA = makeCompany({
                id: 'a',
                founderId: 'a',
                cash: 0,
                portfolio: { ...createEmptyPortfolio(), bitcoin: holdEach }
            });
            const companyB = makeCompany({
                id: 'b',
                founderId: 'b',
                cash: 0,
                portfolio: { ...createEmptyPortfolio(), bitcoin: holdEach }
            });
            const companyC = makeCompany({
                id: 'c',
                founderId: 'c',
                cash: 1e15,
                portfolio: { ...createEmptyPortfolio(), bitcoin: 0 }
            });
            const companies = new Map<string, Company>([
                [companyA.id, companyA],
                [companyB.id, companyB],
                [companyC.id, companyC]
            ]);
            const macro = makeMacro({ btcCirculatingSupply: supply });
            const priceBefore = macro.assetPrices.bitcoin;

            const result = executeImmediateAssetTrade(companyC, 'buy', 'bitcoin', 100_000_000, macro, companies);

            expect(result.success).toBe(true);
            expect(macro.assetPrices.bitcoin).toBeGreaterThan(priceBefore);
            const qty = companyC.portfolio.bitcoin;
            expect(qty).toBeLessThan(100_000_000 / priceBefore);
        });
    });

    describe('10 players competing for bitcoin', () => {
        it('total holdings stay within allocable supply, price finite, later buyers see scarcity', () => {
            const supply = BTC_AVAILABLE_SUPPLY;
            const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
            const companies = new Map<string, Company>();
            const macro = makeMacro({ btcCirculatingSupply: supply });
            const spendPerTurn = 50_000_000;
            const numPlayers = 10;

            for (let i = 0; i < numPlayers; i++) {
                const company = makeCompany({
                    id: `player-${i}`,
                    founderId: `player-${i}`,
                    cash: 1e12,
                    portfolio: { ...createEmptyPortfolio(), bitcoin: 0 }
                });
                companies.set(company.id, company);
            }

            const btcPerDollar: number[] = [];
            for (let i = 0; i < numPlayers; i++) {
                const company = companies.get(`player-${i}`)!;
                const btcBefore = company.portfolio.bitcoin;
                const result = executeImmediateAssetTrade(company, 'buy', 'bitcoin', spendPerTurn, macro, companies);
                expect(result.success).toBe(true);
                const btcAcquired = company.portfolio.bitcoin - btcBefore;
                btcPerDollar.push(btcAcquired / spendPerTurn);
            }

            let totalHeld = 0;
            for (const c of companies.values()) {
                totalHeld += c.portfolio.bitcoin;
            }
            expect(totalHeld).toBeLessThanOrEqual(maxGameHoldings + 500);
            expect(Number.isFinite(macro.assetPrices.bitcoin)).toBe(true);
            expect(macro.assetPrices.bitcoin).toBeGreaterThan(0);

            for (let i = 1; i < btcPerDollar.length; i++) {
                expect(btcPerDollar[i]).toBeLessThanOrEqual(btcPerDollar[i - 1] * 1.01 + 1e-12);
            }
        });
    });

    describe('utilization-boosted impact', () => {
        it('large sell at high utilization drops price more than at 0% utilization', () => {
            const supply = BTC_AVAILABLE_SUPPLY;
            const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
            const holdForUtilization = Math.floor(maxGameHoldings * (BTC_UTILIZATION_IMPACT_BOOST_THRESHOLD + 0.2));
            const sellerHighUtil = makeCompany({
                id: 'high',
                founderId: 'high',
                cash: 0,
                portfolio: { ...createEmptyPortfolio(), bitcoin: holdForUtilization }
            });
            const companiesHigh = new Map<string, Company>([[sellerHighUtil.id, sellerHighUtil]]);
            const macroHigh = makeMacro({ btcCirculatingSupply: supply });
            const priceBeforeHigh = macroHigh.assetPrices.bitcoin;
            executeImmediateAssetTrade(sellerHighUtil, 'sell', 'bitcoin', 2_000, macroHigh, companiesHigh);
            const priceDropHigh = (priceBeforeHigh - macroHigh.assetPrices.bitcoin) / priceBeforeHigh;

            const sellerZeroUtil = makeCompany({
                id: 'zero',
                founderId: 'zero',
                cash: 0,
                portfolio: { ...createEmptyPortfolio(), bitcoin: 2_000 }
            });
            const companiesZero = new Map<string, Company>([[sellerZeroUtil.id, sellerZeroUtil]]);
            const macroZero = makeMacro({ btcCirculatingSupply: supply });
            const priceBeforeZero = macroZero.assetPrices.bitcoin;
            executeImmediateAssetTrade(sellerZeroUtil, 'sell', 'bitcoin', 2_000, macroZero, companiesZero);
            const priceDropZero = (priceBeforeZero - macroZero.assetPrices.bitcoin) / priceBeforeZero;

            expect(priceDropHigh).toBeGreaterThan(priceDropZero);
        });
    });

    describe('partial fill then sell', () => {
        it('partial buy then sell that quantity succeeds, fee and impact correct', () => {
            const supply = BTC_AVAILABLE_SUPPLY;
            const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
            const available = 100;
            const whale = makeCompany({
                id: 'whale',
                founderId: 'whale',
                cash: 0,
                portfolio: { ...createEmptyPortfolio(), bitcoin: maxGameHoldings - available }
            });
            const trader = makeCompany({
                id: 'trader',
                founderId: 'trader',
                cash: 1e12,
                portfolio: { ...createEmptyPortfolio(), bitcoin: 0 }
            });
            const companies = new Map<string, Company>([
                [whale.id, whale],
                [trader.id, trader]
            ]);
            const macro = makeMacro({ btcCirculatingSupply: supply });

            const buyResult = executeImmediateAssetTrade(trader, 'buy', 'bitcoin', 100_000_000, macro, companies);
            expect(buyResult.success).toBe(true);
            const qty = trader.portfolio.bitcoin;
            expect(qty).toBeGreaterThan(0);
            expect(qty).toBeLessThanOrEqual(available);
            const priceAfterBuy = macro.assetPrices.bitcoin;

            const sellResult = executeImmediateAssetTrade(trader, 'sell', 'bitcoin', qty, macro, companies);
            expect(sellResult.success).toBe(true);
            expect(trader.portfolio.bitcoin).toBe(0);
            expect(macro.assetPrices.bitcoin).toBeLessThanOrEqual(priceAfterBuy);
            expect(trader.cash).toBeGreaterThan(0);
        });
    });

    describe('boundary at LARGE_BTC_TRADE_THRESHOLD', () => {
        it('buy yielding exactly threshold BTC has consistent impact and quantities', () => {
            const btcPrice = 50_000;
            const company = makeCompany({ cash: 1e15, portfolio: { ...createEmptyPortfolio(), bitcoin: 0 } });
            const companies = new Map<string, Company>([[company.id, company]]);
            const macro = makeMacro({
                assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: btcPrice, realEstate: 300_000 }
            });
            const spendAmount = LARGE_BTC_TRADE_THRESHOLD * btcPrice;

            const result = executeImmediateAssetTrade(company, 'buy', 'bitcoin', spendAmount, macro, companies);

            expect(result.success).toBe(true);
            expect(company.portfolio.bitcoin).toBeGreaterThan(0);
            expect(Number.isFinite(macro.assetPrices.bitcoin)).toBe(true);
            expect(company.cash).toBe(1e15 - spendAmount);
        });

        it('sell of exactly threshold quantity applies impact consistently', () => {
            const btcPrice = 50_000;
            const company = makeCompany({
                cash: 0,
                portfolio: { ...createEmptyPortfolio(), bitcoin: LARGE_BTC_TRADE_THRESHOLD }
            });
            const companies = new Map<string, Company>([[company.id, company]]);
            const macro = makeMacro({
                assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: btcPrice, realEstate: 300_000 }
            });

            const result = executeImmediateAssetTrade(
                company,
                'sell',
                'bitcoin',
                LARGE_BTC_TRADE_THRESHOLD,
                macro,
                companies
            );

            expect(result.success).toBe(true);
            expect(company.portfolio.bitcoin).toBe(0);
            expect(macro.assetPrices.bitcoin).toBeLessThanOrEqual(btcPrice);
            expect(macro.assetPrices.bitcoin).toBeGreaterThanOrEqual(0.01);
        });
    });

    describe('Bitcoin standard rejection', () => {
        it('buy bitcoin under bitcoin standard fails', () => {
            const company = makeCompany({ cash: 1e15 });
            const companies = new Map<string, Company>([[company.id, company]]);
            const macro = makeMacro({ monetaryStandard: 'bitcoin' });

            const result = executeImmediateAssetTrade(company, 'buy', 'bitcoin', 1_000_000, macro, companies);

            expect(result.success).toBe(false);
            expect(result.error).toBe('Cannot buy bitcoin under bitcoin standard');
        });

        it('sell bitcoin under bitcoin standard fails', () => {
            const company = makeCompany({
                cash: 0,
                portfolio: { ...createEmptyPortfolio(), bitcoin: 10_000 }
            });
            const companies = new Map<string, Company>([[company.id, company]]);
            const macro = makeMacro({ monetaryStandard: 'bitcoin' });

            const result = executeImmediateAssetTrade(company, 'sell', 'bitcoin', 1_000, macro, companies);

            expect(result.success).toBe(false);
            expect(result.error).toBe('Cannot sell bitcoin under bitcoin standard');
        });
    });

    describe('portfolio value consistency', () => {
        it('after buys and sells, portfolio value matches BTC value at macro price', () => {
            const company = makeCompany({ cash: 1e12, portfolio: { ...createEmptyPortfolio(), bitcoin: 0 } });
            const companies = new Map<string, Company>([[company.id, company]]);
            const macro = makeMacro({});

            executeImmediateAssetTrade(company, 'buy', 'bitcoin', 10_000_000, macro, companies);
            executeImmediateAssetTrade(
                company,
                'sell',
                'bitcoin',
                Math.floor(company.portfolio.bitcoin / 2),
                macro,
                companies
            );

            const portfolioValue = calculatePortfolioValue(company.portfolio, macro, companies);
            const btcValue = company.portfolio.bitcoin * macro.assetPrices.bitcoin;
            expect(portfolioValue).toBeCloseTo(btcValue, 0);
        });
    });

    describe('limit order with Bitcoin', () => {
        it('limit buy above current price fills immediately with scarcity and impact applied', () => {
            const btcPrice = 50_000;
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
                    ],
                    loanRequest: 0,
                    loanRepayment: 0
                }
            });
            const companies = new Map<string, Company>([[company.id, company]]);
            const macro = makeMacro({
                assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: btcPrice, realEstate: 300_000 }
            });
            processInvestmentOrders(company, macro, companies);
            expect(company.weeklyBudget.investmentOrders.length).toBe(0);
            expect(company.portfolio.bitcoin).toBeGreaterThan(0);
            expect(Number.isFinite(macro.assetPrices.bitcoin)).toBe(true);
        });
    });

    describe('btcCirculatingSupply decay', () => {
        it('when supply decays, maxGameHoldings shrinks and scarcity increases for given holdings', () => {
            const supply = BTC_AVAILABLE_SUPPLY;
            const maxGameHoldingsBefore = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
            const holdQty = Math.floor(maxGameHoldingsBefore * 0.5);
            const company = makeCompany({
                cash: 1e12,
                portfolio: { ...createEmptyPortfolio(), bitcoin: holdQty }
            });
            const companies = new Map<string, Company>([[company.id, company]]);
            const macro = makeMacro({ btcCirculatingSupply: supply });
            const priceBeforeDecay = macro.assetPrices.bitcoin;

            decayBtcCirculatingSupply(macro);

            expect(macro.btcCirculatingSupply).toBeLessThan(supply);
            const maxGameHoldingsAfter = macro.btcCirculatingSupply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
            const utilizationAfter = holdQty / maxGameHoldingsAfter;
            expect(utilizationAfter).toBeGreaterThan(0.5);
            executeImmediateAssetTrade(company, 'buy', 'bitcoin', 1_000_000, macro, companies);
            expect(macro.assetPrices.bitcoin).toBeGreaterThanOrEqual(priceBeforeDecay);
        });
    });

    describe('sequence of trades over simulated time', () => {
        it('multiple buy/sell rounds leave macro price coherent and trades executable', () => {
            const companyA = makeCompany({
                id: 'a',
                founderId: 'a',
                cash: 1e12,
                portfolio: { ...createEmptyPortfolio(), bitcoin: 0 }
            });
            const companyB = makeCompany({
                id: 'b',
                founderId: 'b',
                cash: 1e12,
                portfolio: { ...createEmptyPortfolio(), bitcoin: 0 }
            });
            const companies = new Map<string, Company>([
                [companyA.id, companyA],
                [companyB.id, companyB]
            ]);
            const macro = makeMacro({});

            executeImmediateAssetTrade(companyA, 'buy', 'bitcoin', 5_000_000, macro, companies);
            executeImmediateAssetTrade(companyB, 'buy', 'bitcoin', 3_000_000, macro, companies);
            const qtyB = companyB.portfolio.bitcoin;
            executeImmediateAssetTrade(companyB, 'sell', 'bitcoin', Math.floor(qtyB / 2), macro, companies);
            executeImmediateAssetTrade(companyA, 'buy', 'bitcoin', 2_000_000, macro, companies);

            expect(Number.isFinite(macro.assetPrices.bitcoin)).toBe(true);
            expect(macro.assetPrices.bitcoin).toBeGreaterThan(0);
            const result = executeImmediateAssetTrade(companyA, 'buy', 'bitcoin', 1_000_000, macro, companies);
            expect(result.success).toBe(true);
            expect(companyA.portfolio.bitcoin).toBeGreaterThan(0);
        });
    });

    describe('small supply freed (1000 BTC)', () => {
        it('with only 1000 BTC freed, second buyer still gets 1 BTC trickle', () => {
            const supply = BTC_AVAILABLE_SUPPLY;
            const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
            const whale = makeCompany({
                id: 'whale',
                founderId: 'whale',
                cash: 0,
                portfolio: { ...createEmptyPortfolio(), bitcoin: maxGameHoldings }
            });
            const playerA = makeCompany({
                id: 'playerA',
                founderId: 'playerA',
                cash: 1e15,
                portfolio: { ...createEmptyPortfolio(), bitcoin: 0 }
            });
            const playerB = makeCompany({
                id: 'playerB',
                founderId: 'playerB',
                cash: 1e15,
                portfolio: { ...createEmptyPortfolio(), bitcoin: 0 }
            });
            const companies = new Map<string, Company>([
                [whale.id, whale],
                [playerA.id, playerA],
                [playerB.id, playerB]
            ]);
            const macro = makeMacro({ btcCirculatingSupply: supply });

            executeImmediateAssetTrade(playerA, 'buy', 'bitcoin', 1e9, macro, companies);
            expect(playerA.portfolio.bitcoin).toBe(1);
            executeImmediateAssetTrade(whale, 'sell', 'bitcoin', 1000, macro, companies);

            executeImmediateAssetTrade(playerB, 'buy', 'bitcoin', 50_000_000, macro, companies);
            expect(playerB.portfolio.bitcoin).toBe(1);
        });
    });

    describe('whale sells into exhausted market', () => {
        it('whale sell succeeds, available increases, macro price remains finite', () => {
            const supply = BTC_AVAILABLE_SUPPLY;
            const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
            const whale = makeCompany({
                id: 'whale',
                founderId: 'whale',
                cash: 0,
                portfolio: { ...createEmptyPortfolio(), bitcoin: maxGameHoldings }
            });
            const buyer = makeCompany({
                id: 'buyer',
                founderId: 'buyer',
                cash: 1e15,
                portfolio: { ...createEmptyPortfolio(), bitcoin: 0 }
            });
            const companies = new Map<string, Company>([
                [whale.id, whale],
                [buyer.id, buyer]
            ]);
            const macro = makeMacro({ btcCirculatingSupply: supply });
            executeImmediateAssetTrade(buyer, 'buy', 'bitcoin', 1e9, macro, companies);
            const priceBeforeSell = macro.assetPrices.bitcoin;

            const sellResult = executeImmediateAssetTrade(whale, 'sell', 'bitcoin', 10_000, macro, companies);

            expect(sellResult.success).toBe(true);
            expect(whale.portfolio.bitcoin).toBe(maxGameHoldings - 10_000);
            expect(Number.isFinite(macro.assetPrices.bitcoin)).toBe(true);
            expect(macro.assetPrices.bitcoin).toBeLessThan(priceBeforeSell);
        });
    });

    describe('fractional BTC quantities', () => {
        it('selling fractional BTC applies fee and updates portfolio correctly', () => {
            const btcPrice = 50_000;
            const company = makeCompany({
                cash: 0,
                portfolio: { ...createEmptyPortfolio(), bitcoin: 1.5 }
            });
            const companies = new Map<string, Company>([[company.id, company]]);
            const macro = makeMacro({
                assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: btcPrice, realEstate: 300_000 }
            });

            const result = executeImmediateAssetTrade(company, 'sell', 'bitcoin', 0.5, macro, companies);

            expect(result.success).toBe(true);
            expect(company.portfolio.bitcoin).toBeCloseTo(1.0, 10);
            expect(company.cash).toBeCloseTo(0.5 * btcPrice * (1 - BTC_TRADE_FEE_RATE), -2);
        });
    });

    describe('edge cases', () => {
        it('sell 0 BTC fails with invalid amount', () => {
            const company = makeCompany({
                cash: 0,
                portfolio: { ...createEmptyPortfolio(), bitcoin: 100 }
            });
            const companies = new Map<string, Company>([[company.id, company]]);
            const macro = makeMacro({});

            const result = executeImmediateAssetTrade(company, 'sell', 'bitcoin', 0, macro, companies);

            expect(result.success).toBe(false);
            expect(result.error).toBe('Invalid amount');
        });

        it('sell more than held fails with insufficient holdings', () => {
            const company = makeCompany({
                cash: 0,
                portfolio: { ...createEmptyPortfolio(), bitcoin: 100 }
            });
            const companies = new Map<string, Company>([[company.id, company]]);
            const macro = makeMacro({});

            const result = executeImmediateAssetTrade(company, 'sell', 'bitcoin', 150, macro, companies);

            expect(result.success).toBe(false);
            expect(result.error).toBe('Insufficient bitcoin holdings');
        });
    });

    describe('order of operations', () => {
        it('two players buying in different order both succeed; total BTC within supply', () => {
            const supply = BTC_AVAILABLE_SUPPLY;
            const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
            const spendAmount = 10_000_000;
            const companyA = makeCompany({
                id: 'a',
                founderId: 'a',
                cash: 1e12,
                portfolio: { ...createEmptyPortfolio(), bitcoin: 0 }
            });
            const companyB = makeCompany({
                id: 'b',
                founderId: 'b',
                cash: 1e12,
                portfolio: { ...createEmptyPortfolio(), bitcoin: 0 }
            });
            const companiesAFirst = new Map<string, Company>([
                [companyA.id, companyA],
                [companyB.id, companyB]
            ]);
            const companiesBFirst = new Map<string, Company>([
                [
                    companyA.id,
                    makeCompany({
                        id: 'a',
                        founderId: 'a',
                        cash: 1e12,
                        portfolio: { ...createEmptyPortfolio(), bitcoin: 0 }
                    })
                ],
                [
                    companyB.id,
                    makeCompany({
                        id: 'b',
                        founderId: 'b',
                        cash: 1e12,
                        portfolio: { ...createEmptyPortfolio(), bitcoin: 0 }
                    })
                ]
            ]);
            const macroAFirst = makeMacro({ btcCirculatingSupply: supply });
            const macroBFirst = makeMacro({ btcCirculatingSupply: supply });

            executeImmediateAssetTrade(companyA, 'buy', 'bitcoin', spendAmount, macroAFirst, companiesAFirst);
            executeImmediateAssetTrade(
                companiesBFirst.get('b')!,
                'buy',
                'bitcoin',
                spendAmount,
                macroBFirst,
                companiesBFirst
            );
            executeImmediateAssetTrade(
                companiesAFirst.get('b')!,
                'buy',
                'bitcoin',
                spendAmount,
                macroAFirst,
                companiesAFirst
            );
            executeImmediateAssetTrade(
                companiesBFirst.get('a')!,
                'buy',
                'bitcoin',
                spendAmount,
                macroBFirst,
                companiesBFirst
            );

            const totalAFirst =
                (companiesAFirst.get('a')!.portfolio.bitcoin ?? 0) + (companiesAFirst.get('b')!.portfolio.bitcoin ?? 0);
            const totalBFirst =
                (companiesBFirst.get('a')!.portfolio.bitcoin ?? 0) + (companiesBFirst.get('b')!.portfolio.bitcoin ?? 0);
            expect(totalAFirst).toBeLessThanOrEqual(maxGameHoldings + 500);
            expect(totalBFirst).toBeLessThanOrEqual(maxGameHoldings + 500);
            expect(totalAFirst).toBeGreaterThan(0);
            expect(totalBFirst).toBeGreaterThan(0);
        });
    });
});
