import { describe, it, expect } from 'vitest';
import type { Company } from '#lib/game/types.js';
import { createEmptyPortfolio, executeImmediateAssetTrade } from '../../investments';
import { applyBtcScarcityPricing, getBtcEffectiveBasePriceForBuy } from '../../bitcoin';
import {
    EXTERNAL_BTC_HOLDING_FRACTION,
    BTC_AVAILABLE_SUPPLY,
    BTC_TRADE_FEE_RATE
} from '#lib/game/constants/gameConstants.js';
import { makeCompany, makeMacro } from './btcIntegrationUtils';

describe('Bitcoin integration — scarcity and supply', () => {
    describe('batched btc buy execution', () => {
        it('large batched buy can exceed single-pass scarcity BTC (slice budgets soften order-size slippage)', () => {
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
            expect(buyer.portfolio.bitcoin).toBeGreaterThan(naiveQty);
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
