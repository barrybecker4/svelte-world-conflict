import { describe, it, expect } from 'vitest';
import { decideInvestments, AI_BITCOIN_STANDARD_CONVERSION_TAG } from '../budget/investments';
import { getInvestmentCapPercent } from '../budget/investments/capacity';
import { addDays } from '#lib/game/utils/dateUtils.js';
import { minimalCompany, minimalMacro, minimalAiDecisionContext } from './aiTestHelpers';
import { processInvestmentOrders } from '#lib/game/market/investments.js';
import { AI_COMPANY_PRESET_PROFILES } from '../shared/companyPresetProfiles';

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

    it('easy maximalist invests when cash ratio 0.10 (low cash gate); easy diversified does not', () => {
        const macro = minimalMacro({
            bitcoinAdoption: 11,
            marketSentiment: 0.5,
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50000, realEstate: 300000 }
        });
        const maximalistCompany = minimalCompany({
            id: 'max-co',
            cash: 100_000,
            valuation: 1_000_000,
            aiStance: 'maximalist',
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map()
            }
        });
        const diversifiedCompany = minimalCompany({
            id: 'div-co',
            cash: 100_000,
            valuation: 1_000_000,
            aiStance: 'diversified',
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map()
            }
        });
        const maxContext = minimalAiDecisionContext({
            company: maximalistCompany,
            macro,
            gameYear: 2035,
            difficulty: 'easy',
            stance: 'maximalist'
        });
        const divContext = minimalAiDecisionContext({
            company: diversifiedCompany,
            macro,
            gameYear: 2035,
            difficulty: 'easy',
            stance: 'diversified'
        });
        const maxOrders = decideInvestments(maxContext);
        const divOrders = decideInvestments(divContext);
        const maxBuys = maxOrders.filter(o => o.side === 'buy');
        const divBuys = divOrders.filter(o => o.side === 'buy');
        expect(maxBuys.length).toBeGreaterThanOrEqual(1);
        expect(divBuys.length).toBe(0);
    });

    it('easy AI with maximalist stance buys BTC at low adoption (bitcoinAdoption 2)', () => {
        const company = minimalCompany({
            id: 'c1',
            cash: 500_000,
            valuation: 1_000_000,
            aiStance: 'maximalist',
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
            difficulty: 'easy',
            stance: 'maximalist'
        });
        const orders = decideInvestments(context);
        const btcBuys = orders.filter(o => o.asset === 'bitcoin' && o.side === 'buy');
        expect(btcBuys.length).toBeGreaterThanOrEqual(1);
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

    it('easy-investment AI (rd_racer stance) does not buy BTC when adoption <= 10 (bitcoinAdoption 9)', () => {
        const company = minimalCompany({
            id: 'c1',
            cash: 500_000,
            valuation: 1_000_000,
            aiStance: 'rd_racer',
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
            difficulty: 'easy',
            stance: 'rd_racer'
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

    it('hard maximalist allocates more BTC than easy maximalist at the same adoption and cash', () => {
        const company = minimalCompany({
            id: 'c1',
            cash: 500_000,
            valuation: 1_000_000,
            aiStance: 'maximalist',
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
        const ctxHard = minimalAiDecisionContext({
            company,
            macro,
            gameYear: 2035,
            difficulty: 'hard',
            stance: 'maximalist'
        });
        const ctxEasy = minimalAiDecisionContext({
            company,
            macro,
            gameYear: 2035,
            difficulty: 'easy',
            stance: 'maximalist'
        });
        const ordersHard = decideInvestments(ctxHard);
        const ordersEasy = decideInvestments(ctxEasy);
        const btcHard = ordersHard
            .filter(o => o.asset === 'bitcoin' && o.side === 'buy')
            .reduce((s, o) => s + o.amount, 0);
        const btcEasy = ordersEasy
            .filter(o => o.asset === 'bitcoin' && o.side === 'buy')
            .reduce((s, o) => s + o.amount, 0);
        expect(btcHard).toBeGreaterThan(btcEasy);
        expect(getInvestmentCapPercent(ctxHard, true, true)).toBeGreaterThan(
            getInvestmentCapPercent(ctxEasy, true, true)
        );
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

    it('strategy preset concentrates treasury in bitcoin more than google preset', () => {
        const macro = minimalMacro({
            bitcoinAdoption: 25,
            marketSentiment: 0.5,
            inflationRate: 0.03,
            monetaryStandard: 'fiat',
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50000, realEstate: 300000 }
        });
        const strategyCompany = minimalCompany({
            id: 'strategy-co',
            aiCompanyPreset: 'strategy',
            aiStance: 'maximalist',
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
        const googleCompany = minimalCompany({
            id: 'google-co',
            aiCompanyPreset: 'google',
            aiStance: 'diversified',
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

        const strategyOrders = decideInvestments(
            minimalAiDecisionContext({
                company: strategyCompany,
                macro,
                difficulty: 'medium',
                stance: 'maximalist',
                profile: AI_COMPANY_PRESET_PROFILES.strategy
            })
        );
        const googleOrders = decideInvestments(
            minimalAiDecisionContext({
                company: googleCompany,
                macro,
                difficulty: 'medium',
                stance: 'diversified',
                profile: AI_COMPANY_PRESET_PROFILES.google
            })
        );

        const strategyBtc = strategyOrders
            .filter(o => o.asset === 'bitcoin' && o.side === 'buy')
            .reduce((sum, o) => sum + o.amount, 0);
        const googleBtc = googleOrders
            .filter(o => o.asset === 'bitcoin' && o.side === 'buy')
            .reduce((sum, o) => sum + o.amount, 0);
        expect(strategyBtc).toBeGreaterThan(googleBtc);
    });
});
