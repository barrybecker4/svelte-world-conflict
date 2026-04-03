import { describe, it, expect } from 'vitest';
import type { Company } from '$lib/game/types';
import { createEmptyPortfolio, processInvestmentOrders, executeImmediateAssetTrade } from '../../investments';
import { decayBtcCirculatingSupply } from '../../bitcoin';
import { EXTERNAL_BTC_HOLDING_FRACTION, BTC_AVAILABLE_SUPPLY } from '$lib/game/constants/gameConstants';
import { makeCompany, makeMacro } from './btcIntegrationUtils';

describe('Bitcoin integration — standard, limits, decay', () => {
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
});
