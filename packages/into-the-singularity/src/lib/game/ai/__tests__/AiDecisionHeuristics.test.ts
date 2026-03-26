import { describe, it, expect } from 'vitest';
import {
    calculateCashRatio,
    getDifficultyMultiplier,
    decideRDPercent,
    decideInvestments,
    decideLoanRequest,
    decideLoanRepayment,
    AI_BITCOIN_STANDARD_CONVERSION_TAG
} from '../AiDecisionHeuristics';
import { addDays } from '$lib/game/utils/dateUtils';
import { minimalCompany, minimalMacro, minimalAiDecisionContext } from './aiTestHelpers';
import { processInvestmentOrders } from '$lib/game/market/investments';

describe('calculateCashRatio', () => {
    it('returns 0 when valuation is 0', () => {
        const company = minimalCompany({ id: 'c1', valuation: 0, cash: 100 });
        expect(calculateCashRatio(company)).toBe(0);
    });

    it('returns cash/valuation when valuation > 0', () => {
        const company = minimalCompany({ id: 'c1', valuation: 100, cash: 25 });
        expect(calculateCashRatio(company)).toBe(0.25);
    });
});

describe('getDifficultyMultiplier', () => {
    const multipliers = { easy: 0.5, medium: 1.0, hard: 2.0 };

    it('returns easy multiplier', () => {
        expect(getDifficultyMultiplier('easy', multipliers)).toBe(0.5);
    });

    it('returns medium multiplier', () => {
        expect(getDifficultyMultiplier('medium', multipliers)).toBe(1.0);
    });

    it('returns hard multiplier', () => {
        expect(getDifficultyMultiplier('hard', multipliers)).toBe(2.0);
    });
});

describe('decideRDPercent', () => {
    const baseContext = minimalAiDecisionContext({
        company: minimalCompany({ id: 'c1' }),
        macro: minimalMacro(),
        gameYear: 2035,
        difficulty: 'medium'
    });

    it('returns value in 0-100 range', () => {
        const pct = decideRDPercent(baseContext);
        expect(pct).toBeGreaterThanOrEqual(0);
        expect(pct).toBeLessThanOrEqual(100);
    });

    it('returns higher base for ai_ml industry than consumer_tech', () => {
        const aiContext = { ...baseContext, company: minimalCompany({ id: 'c1', industry: 'ai_ml' }) };
        const consumerContext = { ...baseContext, company: minimalCompany({ id: 'c2', industry: 'consumer_tech' }) };
        expect(decideRDPercent(aiContext)).toBeGreaterThan(decideRDPercent(consumerContext));
    });
});

describe('decideLoanRequest', () => {
    const baseContext = minimalAiDecisionContext({
        company: minimalCompany({
            id: 'c1',
            cash: 50_000,
            valuation: 1_000_000,
            dailyRevenue: 20_000,
            dailyCosts: { ...minimalCompany({ id: 'x' }).dailyCosts, total: 10_000 }
        }),
        macro: minimalMacro(),
        gameYear: 2035,
        difficulty: 'medium'
    });

    it('returns 0 when cash ratio is high', () => {
        const rich = minimalCompany({ id: 'c1', cash: 500_000, valuation: 1_000_000 });
        const ctx = { ...baseContext, company: rich };
        expect(decideLoanRequest(ctx)).toBe(0);
    });

    it('returns 0 when unprofitable', () => {
        const unprofitable = minimalCompany({
            id: 'c1',
            cash: 50_000,
            valuation: 1_000_000,
            dailyRevenue: 5_000,
            dailyCosts: { ...baseContext.company.dailyCosts, total: 20_000 }
        });
        const ctx = { ...baseContext, company: unprofitable };
        expect(decideLoanRequest(ctx)).toBe(0);
    });

    it('returns 0 when debt ratio >= 0.2', () => {
        const leveraged = minimalCompany({
            id: 'c1',
            cash: 50_000,
            valuation: 1_000_000,
            totalDebt: 250_000,
            creditLine: 500_000,
            creditUsed: 200_000,
            dailyRevenue: 20_000,
            dailyCosts: { ...baseContext.company.dailyCosts, total: 10_000 }
        });
        const ctx = { ...baseContext, company: leveraged };
        expect(decideLoanRequest(ctx)).toBe(0);
    });

    it('returns 0 when monetary standard is bitcoin', () => {
        const bitcoinMacro = { ...baseContext.macro, monetaryStandard: 'bitcoin' as const };
        const company = minimalCompany({
            id: 'c1',
            cash: 50_000,
            valuation: 1_000_000,
            totalDebt: 0,
            creditLine: 500_000,
            creditUsed: 0,
            dailyRevenue: 20_000,
            dailyCosts: { ...baseContext.company.dailyCosts, total: 10_000 }
        });
        const ctx = { ...baseContext, company, macro: bitcoinMacro };
        expect(decideLoanRequest(ctx)).toBe(0);
    });

    it('returns positive when conditions met (fiat, low debt, remaining credit)', () => {
        const company = minimalCompany({
            id: 'c1',
            cash: 50_000,
            valuation: 1_000_000,
            totalDebt: 50_000,
            creditLine: 500_000,
            creditUsed: 50_000,
            dailyRevenue: 20_000,
            dailyCosts: { ...baseContext.company.dailyCosts, total: 10_000, debtService: 500 }
        });
        const ctx = { ...baseContext, company };
        const result = decideLoanRequest(ctx);
        expect(result).toBeGreaterThan(0);
    });
});

describe('decideInvestments', () => {
    it('returns BTC buy order when bitcoin_standard_approaching occurred and currentDate is past company conversion week', () => {
        const triggerDate = new Date('2035-07-01');
        const approachDate = addDays(triggerDate, -26 * 7);
        const macro = minimalMacro({
            occurredEventIds: ['bitcoin_standard_approaching'],
            monetaryStandard: 'fiat',
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50000, realEstate: 300000 },
            pendingCascades: [{ eventId: 'bitcoin_standard', triggerDate }]
        });
        const company = minimalCompany({
            id: 'ai-convert-co',
            cash: 100_000,
            valuation: 1_000_000,
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map()
            }
        });
        const currentDate = addDays(approachDate, 20 * 7);
        const context = minimalAiDecisionContext({
            company,
            macro,
            gameYear: 2035,
            difficulty: 'medium',
            currentDate
        });
        const orders = decideInvestments(context);
        expect(orders).toHaveLength(1);
        expect(orders[0]).toMatchObject({
            asset: 'bitcoin',
            type: 'market',
            side: 'buy'
        });
        expect(orders[0].amount).toBeGreaterThanOrEqual(company.cash * 0.6);
        expect(orders[0].amount).toBeLessThanOrEqual(company.cash * 0.8);
    });

    it('returns no BTC conversion when monetary standard already bitcoin', () => {
        const triggerDate = new Date('2035-07-01');
        const approachDate = addDays(triggerDate, -26 * 7);
        const macro = minimalMacro({
            occurredEventIds: ['bitcoin_standard_approaching'],
            monetaryStandard: 'bitcoin',
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50000, realEstate: 300000 },
            pendingCascades: [{ eventId: 'bitcoin_standard', triggerDate }]
        });
        const company = minimalCompany({
            id: 'c1',
            cash: 100_000,
            valuation: 1_000_000,
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map()
            }
        });
        const currentDate = addDays(approachDate, 25 * 7);
        const context = minimalAiDecisionContext({
            company,
            macro,
            gameYear: 2035,
            difficulty: 'medium',
            currentDate
        });
        const orders = decideInvestments(context);
        const btcBuys = orders.filter(o => o.asset === 'bitcoin' && o.side === 'buy');
        expect(btcBuys.length).toBe(0);
    });

    it('medium AI buys significant BTC when cash-rich, bitcoinAdoption 10 (strong BTC incentive)', () => {
        const company = minimalCompany({
            id: 'c1',
            cash: 500_000,
            valuation: 1_000_000,
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map()
            }
        });
        const macro = minimalMacro({
            bitcoinAdoption: 10,
            marketSentiment: 0.5,
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50000, realEstate: 300000 }
        });
        const context = minimalAiDecisionContext({
            company,
            macro,
            gameYear: 2035,
            difficulty: 'medium'
        });
        const orders = decideInvestments(context);
        const btcBuys = orders.filter(o => o.asset === 'bitcoin' && o.side === 'buy');
        expect(btcBuys.length).toBeGreaterThanOrEqual(1);
        const totalBtcAmount = btcBuys.reduce((sum, o) => sum + (o.amount ?? 0), 0);
        expect(totalBtcAmount).toBeGreaterThanOrEqual(100);
    });

    it('hard AI buys BTC even at low adoption (bitcoinAdoption 2)', () => {
        const company = minimalCompany({
            id: 'c1',
            cash: 500_000,
            valuation: 1_000_000,
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map()
            }
        });
        const macro = minimalMacro({
            bitcoinAdoption: 2,
            marketSentiment: 0.5,
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50000, realEstate: 300000 }
        });
        const context = minimalAiDecisionContext({
            company,
            macro,
            gameYear: 2035,
            difficulty: 'hard'
        });
        const orders = decideInvestments(context);
        const btcBuys = orders.filter(o => o.asset === 'bitcoin' && o.side === 'buy');
        expect(btcBuys.length).toBeGreaterThanOrEqual(1);
    });

    it('easy AI buys BTC when adoption > 10 (bitcoinAdoption 11)', () => {
        const company = minimalCompany({
            id: 'c1',
            cash: 500_000,
            valuation: 1_000_000,
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map()
            }
        });
        const macro = minimalMacro({
            bitcoinAdoption: 11,
            marketSentiment: 0.5,
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50000, realEstate: 300000 }
        });
        const context = minimalAiDecisionContext({
            company,
            macro,
            gameYear: 2035,
            difficulty: 'easy'
        });
        const orders = decideInvestments(context);
        const btcBuys = orders.filter(o => o.asset === 'bitcoin' && o.side === 'buy');
        expect(btcBuys.length).toBeGreaterThanOrEqual(1);
    });

    it('easy AI does not buy BTC when adoption <= 10 (bitcoinAdoption 9)', () => {
        const company = minimalCompany({
            id: 'c1',
            cash: 500_000,
            valuation: 1_000_000,
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map()
            }
        });
        const macro = minimalMacro({
            bitcoinAdoption: 9,
            marketSentiment: 0.5,
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50000, realEstate: 300000 }
        });
        const context = minimalAiDecisionContext({
            company,
            macro,
            gameYear: 2035,
            difficulty: 'easy'
        });
        const orders = decideInvestments(context);
        const btcBuys = orders.filter(o => o.asset === 'bitcoin' && o.side === 'buy');
        expect(btcBuys.length).toBe(0);
    });

    it('hard AI buys more BTC at high adoption than at low adoption', () => {
        const company = minimalCompany({
            id: 'c1',
            cash: 500_000,
            valuation: 1_000_000,
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map()
            }
        });
        const macroLow = minimalMacro({
            bitcoinAdoption: 5,
            marketSentiment: 0.5,
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50000, realEstate: 300000 }
        });
        const macroHigh = minimalMacro({
            bitcoinAdoption: 70,
            marketSentiment: 0.5,
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50000, realEstate: 300000 }
        });
        const ordersLow = decideInvestments(
            minimalAiDecisionContext({
                company,
                macro: macroLow,
                gameYear: 2035,
                difficulty: 'hard'
            })
        );
        const ordersHigh = decideInvestments(
            minimalAiDecisionContext({
                company,
                macro: macroHigh,
                gameYear: 2035,
                difficulty: 'hard'
            })
        );
        const btcLow = ordersLow.filter(o => o.asset === 'bitcoin' && o.side === 'buy');
        const btcHigh = ordersHigh.filter(o => o.asset === 'bitcoin' && o.side === 'buy');
        expect(btcLow.length).toBeGreaterThanOrEqual(1);
        expect(btcHigh.length).toBeGreaterThanOrEqual(1);
        const amountLow = btcLow.reduce((sum, o) => sum + (o.amount ?? 0), 0);
        const amountHigh = btcHigh.reduce((sum, o) => sum + (o.amount ?? 0), 0);
        expect(amountHigh).toBeGreaterThanOrEqual(amountLow);
        expect(amountLow).toBeGreaterThanOrEqual(100);
    });

    it('hard AI allocates more BTC than medium at the same adoption and cash', () => {
        const company = minimalCompany({
            id: 'c1',
            cash: 500_000,
            valuation: 1_000_000,
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map()
            }
        });
        const macro = minimalMacro({
            bitcoinAdoption: 25,
            marketSentiment: 0.5,
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50000, realEstate: 300000 }
        });
        const ordersMedium = decideInvestments(
            minimalAiDecisionContext({ company, macro, gameYear: 2035, difficulty: 'medium' })
        );
        const ordersHard = decideInvestments(
            minimalAiDecisionContext({ company, macro, gameYear: 2035, difficulty: 'hard' })
        );
        const btcMedium = ordersMedium.filter(o => o.asset === 'bitcoin' && o.side === 'buy');
        const btcHard = ordersHard.filter(o => o.asset === 'bitcoin' && o.side === 'buy');
        const amtMedium = btcMedium.reduce((s, o) => s + o.amount, 0);
        const amtHard = btcHard.reduce((s, o) => s + o.amount, 0);
        expect(amtHard).toBeGreaterThan(amtMedium);
    });

    it('when adoption >= 10, company with 0 BTC gets at least one BTC buy (any difficulty)', () => {
        const company = minimalCompany({
            id: 'c1',
            cash: 500_000,
            valuation: 1_000_000,
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map()
            }
        });
        const macro = minimalMacro({
            bitcoinAdoption: 15,
            marketSentiment: 0.5,
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50000, realEstate: 300000 }
        });
        for (const difficulty of ['easy', 'medium', 'hard'] as const) {
            const orders = decideInvestments(
                minimalAiDecisionContext({
                    company,
                    macro,
                    gameYear: 2035,
                    difficulty
                })
            );
            const btcBuys = orders.filter(o => o.asset === 'bitcoin' && o.side === 'buy');
            expect(btcBuys.length, `expected at least one BTC buy for difficulty ${difficulty}`).toBeGreaterThanOrEqual(
                1
            );
            const totalBtcAmount = btcBuys.reduce((sum, o) => sum + (o.amount ?? 0), 0);
            expect(totalBtcAmount, `BTC order amount should be >= 100 for ${difficulty}`).toBeGreaterThanOrEqual(100);
        }
    });

    it('medium AI buys gold when inflation high (no BTC/stocks to leave budget)', () => {
        const company = minimalCompany({
            id: 'c1',
            cash: 500_000,
            valuation: 1_000_000,
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map()
            }
        });
        const macro = minimalMacro({
            bitcoinAdoption: 0,
            marketSentiment: 0.3,
            inflationRate: 0.08,
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50000, realEstate: 300000 }
        });
        const context = minimalAiDecisionContext({
            company,
            macro,
            gameYear: 2035,
            difficulty: 'medium'
        });
        const orders = decideInvestments(context);
        const goldBuys = orders.filter(o => o.asset === 'gold' && o.side === 'buy');
        expect(goldBuys.length).toBeGreaterThanOrEqual(1);
    });

    it('medium AI buys bonds when fiat standard (low adoption/sentiment to leave budget)', () => {
        const company = minimalCompany({
            id: 'c1',
            cash: 500_000,
            valuation: 1_000_000,
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map()
            }
        });
        const macro = minimalMacro({
            bitcoinAdoption: 0,
            marketSentiment: 0.3,
            inflationRate: 0.02,
            monetaryStandard: 'fiat',
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50000, realEstate: 300000 }
        });
        const context = minimalAiDecisionContext({
            company,
            macro,
            gameYear: 2035,
            difficulty: 'medium'
        });
        const orders = decideInvestments(context);
        const bondBuys = orders.filter(o => o.asset === 'bond_index' && o.side === 'buy');
        expect(bondBuys.length).toBeGreaterThanOrEqual(1);
    });

    it('does not schedule bitcoin-standard conversion more than once after tagged order executes', () => {
        const triggerDate = new Date('2035-07-01');
        const approachDate = addDays(triggerDate, -26 * 7);
        const macro = minimalMacro({
            occurredEventIds: ['bitcoin_standard_approaching'],
            bitcoinAdoption: 0,
            marketSentiment: 0,
            inflationRate: 0,
            monetaryStandard: 'fiat',
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50_000, realEstate: 300_000 },
            pendingCascades: [{ eventId: 'bitcoin_standard', triggerDate }]
        });
        const company = minimalCompany({
            id: 'ai-once',
            cash: 200_000,
            valuation: 1_000_000,
            aiState: {},
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map()
            }
        });
        const companies = new Map([[company.id, company]]);
        const context = minimalAiDecisionContext({
            company,
            macro,
            gameYear: 2035,
            difficulty: 'medium',
            currentDate: addDays(approachDate, 26 * 7)
        });

        const firstOrders = decideInvestments(context);
        expect(firstOrders).toHaveLength(1);
        expect(firstOrders[0].strategyTag).toBe(AI_BITCOIN_STANDARD_CONVERSION_TAG);

        company.weeklyBudget.investmentOrders = firstOrders;
        processInvestmentOrders(company, macro, companies);

        expect(company.aiState?.bitcoinStandardConversionCompleted).toBe(true);

        const secondOrders = decideInvestments(context);
        expect(secondOrders.some(order => order.strategyTag === AI_BITCOIN_STANDARD_CONVERSION_TAG)).toBe(false);
    });

    it('liquidates non-bitcoin assets before bitcoin during cash emergency', () => {
        const company = minimalCompany({
            id: 'cash-poor',
            cash: 10_000,
            valuation: 1_000_000,
            portfolio: {
                stock_index: 40,
                bond_index: 30,
                gold: 20,
                bitcoin: 5,
                real_estate: 0,
                player_companies: new Map()
            }
        });
        const macro = minimalMacro({
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2_000, bitcoin: 50_000, realEstate: 300_000 }
        });

        const orders = decideInvestments(
            minimalAiDecisionContext({
                company,
                macro,
                gameYear: 2035,
                difficulty: 'medium'
            })
        );

        expect(orders.map(order => order.asset)).toEqual(['stock_index', 'gold', 'bond_index']);
        expect(orders.some(order => order.asset === 'bitcoin')).toBe(false);
    });
});

describe('decideLoanRepayment', () => {
    const baseContext = minimalAiDecisionContext({
        company: minimalCompany({ id: 'c1', totalDebt: 100_000, cash: 500_000, valuation: 1_000_000 }),
        macro: minimalMacro(),
        gameYear: 2035,
        difficulty: 'medium'
    });

    it('returns 0 when no debt', () => {
        const noDebt = minimalCompany({ id: 'c1', totalDebt: 0 });
        expect(decideLoanRepayment({ ...baseContext, company: noDebt })).toBe(0);
    });

    it('returns 0 when cash ratio is low', () => {
        const poor = minimalCompany({ id: 'c1', totalDebt: 100_000, cash: 10_000, valuation: 1_000_000 });
        expect(decideLoanRepayment({ ...baseContext, company: poor })).toBe(0);
    });

    it('returns positive when cash rich and has debt', () => {
        const result = decideLoanRepayment(baseContext);
        expect(result).toBeGreaterThan(0);
    });
});
