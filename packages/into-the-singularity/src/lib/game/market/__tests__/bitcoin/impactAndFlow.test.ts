import { describe, it, expect } from 'vitest';
import type { Company } from '#lib/game/types.js';
import { createEmptyPortfolio, executeImmediateAssetTrade, calculatePortfolioValue } from '../../investments';
import {
    EXTERNAL_BTC_HOLDING_FRACTION,
    BTC_AVAILABLE_SUPPLY,
    LARGE_BTC_TRADE_THRESHOLD,
    BTC_TRADE_FEE_RATE,
    BTC_UTILIZATION_IMPACT_BOOST_THRESHOLD
} from '#lib/game/constants/gameConstants.js';
import { makeCompany, makeMacro } from './btcIntegrationUtils';

describe('Bitcoin integration — impact, flow, and edge cases', () => {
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
});
