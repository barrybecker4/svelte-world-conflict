import { describe, it, expect } from 'vitest';
import type { Company, MacroState, InvestmentOrder } from '$lib/game/types';
import {
    applySubThresholdBtcBuySpotSync,
    executeMarketOrder
} from '../../investments/marketOrderExecution';
import {
    BTC_SMALL_BUY_VWAP_SYNC_MAX_RATIO,
    BTC_SMALL_BUY_SPOT_SYNC_CAP_MULT,
    LARGE_BTC_TRADE_THRESHOLD,
    BTC_PRE_TRADE_IMPACT_FRACTION,
    BTC_TRADE_IMPACT_PER_THRESHOLD,
    BTC_MAX_TRADE_IMPACT,
    EXTERNAL_BTC_HOLDING_FRACTION,
    BTC_AVAILABLE_SUPPLY,
    BTC_TRADE_FEE_RATE
} from '$lib/game/constants/gameConstants';
import { applyBtcScarcityPricing, computeBtcTradeImpact } from '../../bitcoin';
import { executeImmediateAssetTrade } from '../../investments';
import { createEmptyPortfolio } from '../../investments/portfolio';
import { makeCompany, makeMacro } from './btcIntegrationUtils';

function macroWithBtc(spot: number, overrides: Partial<MacroState> = {}): MacroState {
    return {
        btcCirculatingSupply: BTC_AVAILABLE_SUPPLY,
        assetPrices: {
            stockIndex: 100,
            bondIndex: 100,
            gold: 2000,
            bitcoin: spot,
            realEstate: 300_000
        },
        monetaryStandard: 'fiat',
        ...overrides
    } as MacroState;
}

describe('applySubThresholdBtcBuySpotSync', () => {
    it('does nothing when quantity is zero', () => {
        const macro = macroWithBtc(50_000);
        applySubThresholdBtcBuySpotSync(macro, 500_000, 0);
        expect(macro.assetPrices.bitcoin).toBe(50_000);
    });

    it('does nothing when quantity is at or above LARGE_BTC_TRADE_THRESHOLD', () => {
        const macro = macroWithBtc(50_000);
        applySubThresholdBtcBuySpotSync(macro, 9_000_000, LARGE_BTC_TRADE_THRESHOLD);
        expect(macro.assetPrices.bitcoin).toBe(50_000);
        applySubThresholdBtcBuySpotSync(macro, 9_000_000, LARGE_BTC_TRADE_THRESHOLD + 1);
        expect(macro.assetPrices.bitcoin).toBe(50_000);
    });

    it('does nothing when spot is non-positive', () => {
        const macro = macroWithBtc(0);
        applySubThresholdBtcBuySpotSync(macro, 50_000, 100);
        expect(macro.assetPrices.bitcoin).toBe(0);
    });

    it('single-coin fill at 5×+ spot sets spot to execution VWAP (trickle / squeeze path)', () => {
        const macro = macroWithBtc(100_000);
        applySubThresholdBtcBuySpotSync(macro, 500_000, 1);
        expect(macro.assetPrices.bitcoin).toBe(500_000);
    });

    it('single-coin fill below 5× uses capped multi-coin branch when VWAP is 1.001×–100×', () => {
        const macro = macroWithBtc(100_000);
        applySubThresholdBtcBuySpotSync(macro, 350_000, 1);
        expect(macro.assetPrices.bitcoin).toBe(350_000);
    });

    it('multi-coin: moderate VWAP moves spot up to VWAP when under 5× cap', () => {
        const macro = macroWithBtc(100_000);
        applySubThresholdBtcBuySpotSync(macro, 180_000, 50);
        expect(macro.assetPrices.bitcoin).toBe(180_000);
    });

    it('multi-coin: high VWAP is capped at spot × BTC_SMALL_BUY_SPOT_SYNC_CAP_MULT', () => {
        const macro = macroWithBtc(100_000);
        const vwap = 80 * 100_000;
        expect(vwap).toBeLessThanOrEqual(100_000 * BTC_SMALL_BUY_VWAP_SYNC_MAX_RATIO);
        applySubThresholdBtcBuySpotSync(macro, vwap, 40);
        expect(macro.assetPrices.bitcoin).toBe(100_000 * BTC_SMALL_BUY_SPOT_SYNC_CAP_MULT);
    });

    it('multi-coin: VWAP above max ratio does not move spot (avoids re-anchoring to astronomical VWAP)', () => {
        const macro = macroWithBtc(100_000);
        const vwap = 150 * 100_000;
        expect(vwap).toBeGreaterThan(100_000 * BTC_SMALL_BUY_VWAP_SYNC_MAX_RATIO);
        applySubThresholdBtcBuySpotSync(macro, vwap, 40);
        expect(macro.assetPrices.bitcoin).toBe(100_000);
    });

    it('does not sync when VWAP is barely above spot (< 1.001×)', () => {
        const macro = macroWithBtc(100_000);
        applySubThresholdBtcBuySpotSync(macro, 100_000 * 1.0005, 20);
        expect(macro.assetPrices.bitcoin).toBe(100_000);
    });
});

describe('BTC scarcity execution (applyBtcScarcityPricing)', () => {
    it('with abundant supply, execution price stays close to base', () => {
        const macro = makeMacro({});
        const companies = new Map<string, Company>([[makeCompany({}).id, makeCompany({})]]);
        const base = macro.assetPrices.bitcoin!;
        const { price, quantity } = applyBtcScarcityPricing(base, 5_000_000, macro, companies);
        expect(quantity).toBeGreaterThan(10);
        expect(price).toBeGreaterThanOrEqual(base);
        expect(price).toBeLessThan(base * 5);
    });

    it('with very tight allocable supply, marginal price is far above base but finite', () => {
        const supply = BTC_AVAILABLE_SUPPLY;
        const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const whale = makeCompany({
            id: 'w',
            founderId: 'w',
            cash: 0,
            portfolio: { ...createEmptyPortfolio(), bitcoin: maxGameHoldings - 80 }
        });
        const macro = makeMacro({ btcCirculatingSupply: supply });
        const companies = new Map<string, Company>([[whale.id, whale]]);
        const base = macro.assetPrices.bitcoin!;
        const { price, quantity } = applyBtcScarcityPricing(base, 50_000_000, macro, companies);
        expect(quantity).toBeGreaterThan(0);
        expect(price).toBeGreaterThan(base * 10);
        expect(Number.isFinite(price)).toBe(true);
    });
});

describe('BTC trade impact (computeBtcTradeImpact)', () => {
    it('returns zero below LARGE_BTC_TRADE_THRESHOLD', () => {
        const macro = makeMacro({});
        const companies = new Map<string, Company>([[makeCompany({}).id, makeCompany({})]]);
        expect(computeBtcTradeImpact('buy', 999, macro, companies)).toBe(0);
    });

    it('never exceeds BTC_MAX_TRADE_IMPACT per trade', () => {
        const macro = makeMacro({});
        const holder = makeCompany({
            portfolio: { ...createEmptyPortfolio(), bitcoin: 2_000_000 }
        });
        const companies = new Map<string, Company>([[holder.id, holder]]);
        const buyImpact = computeBtcTradeImpact('buy', 500_000, macro, companies);
        const sellImpact = computeBtcTradeImpact('sell', 500_000, macro, companies);
        expect(buyImpact).toBeLessThanOrEqual(BTC_MAX_TRADE_IMPACT);
        expect(sellImpact).toBeLessThanOrEqual(BTC_MAX_TRADE_IMPACT);
    });
});

describe('executeMarketOrder — BTC integration', () => {
    it('liquid market: sub-threshold buy leaves spot unchanged when execution tracks quote', () => {
        const btcPrice = 50_000;
        const company = makeCompany({ cash: 1e15 });
        const macro = makeMacro({
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: btcPrice, realEstate: 300_000 }
        });
        const companies = new Map<string, Company>([[company.id, company]]);
        const spend = 500 * btcPrice;
        const order: InvestmentOrder = { asset: 'bitcoin', type: 'market', side: 'buy', amount: spend };
        const result = executeMarketOrder(company, order, macro, companies);
        expect(result.success).toBe(true);
        expect(macro.assetPrices.bitcoin).toBe(btcPrice);
    });

    it('moderate scarcity: third buyer nudges spot up but not beyond cap × initial quote', () => {
        const supply = BTC_AVAILABLE_SUPPLY;
        const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const holdEach = Math.floor(maxGameHoldings * 0.3);
        const a = makeCompany({
            id: 'a',
            founderId: 'a',
            cash: 0,
            portfolio: { ...createEmptyPortfolio(), bitcoin: holdEach }
        });
        const b = makeCompany({
            id: 'b',
            founderId: 'b',
            cash: 0,
            portfolio: { ...createEmptyPortfolio(), bitcoin: holdEach }
        });
        const c = makeCompany({
            id: 'c',
            founderId: 'c',
            cash: 1e15,
            portfolio: { ...createEmptyPortfolio(), bitcoin: 0 }
        });
        const macro = makeMacro({ btcCirculatingSupply: supply });
        const initial = macro.assetPrices.bitcoin!;
        const companies = new Map<string, Company>([
            [a.id, a],
            [b.id, b],
            [c.id, c]
        ]);
        const order: InvestmentOrder = { asset: 'bitcoin', type: 'market', side: 'buy', amount: 100_000_000 };
        const result = executeMarketOrder(c, order, macro, companies);
        expect(result.success).toBe(true);
        expect(macro.assetPrices.bitcoin).toBeGreaterThan(initial);
        expect(macro.assetPrices.bitcoin).toBeLessThanOrEqual(initial * BTC_SMALL_BUY_SPOT_SYNC_CAP_MULT);
    });

    it('deep scarcity: multi-coin sub-threshold buy must not re-anchor spot to tens of millions', () => {
        const supply = BTC_AVAILABLE_SUPPLY;
        const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        /** Enough free float for a multi-coin fill, but utilization stays high so marginal VWAP ≫ spot. */
        const freeBtc = 400_000;
        const whale = makeCompany({
            id: 'w',
            founderId: 'w',
            cash: 0,
            portfolio: { ...createEmptyPortfolio(), bitcoin: maxGameHoldings - freeBtc }
        });
        const buyer = makeCompany({
            id: 'buyer',
            founderId: 'buyer',
            cash: 1e15,
            portfolio: { ...createEmptyPortfolio(), bitcoin: 0 }
        });
        const macro = makeMacro({ btcCirculatingSupply: supply });
        const initial = macro.assetPrices.bitcoin!;
        const companies = new Map<string, Company>([
            [whale.id, whale],
            [buyer.id, buyer]
        ]);
        const order: InvestmentOrder = { asset: 'bitcoin', type: 'market', side: 'buy', amount: 500_000_000 };
        const result = executeMarketOrder(buyer, order, macro, companies);
        expect(result.success).toBe(true);
        expect(result.quantity).toBeGreaterThan(1);
        expect(result.quantity).toBeLessThan(LARGE_BTC_TRADE_THRESHOLD);
        expect(macro.assetPrices.bitcoin).toBeLessThan(10_000_000);
        expect(macro.assetPrices.bitcoin).toBeLessThanOrEqual(initial * BTC_SMALL_BUY_SPOT_SYNC_CAP_MULT);
    });

    it('supply exhausted: single-coin trickle sets spot to marginal clearing (high but finite)', () => {
        const supply = BTC_AVAILABLE_SUPPLY;
        const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const whale = makeCompany({
            id: 'w',
            founderId: 'w',
            cash: 0,
            portfolio: { ...createEmptyPortfolio(), bitcoin: maxGameHoldings }
        });
        const buyer = makeCompany({
            id: 'buyer',
            founderId: 'buyer',
            cash: 1e15,
            portfolio: { ...createEmptyPortfolio(), bitcoin: 0 }
        });
        const macro = makeMacro({ btcCirculatingSupply: supply });
        const companies = new Map<string, Company>([
            [whale.id, whale],
            [buyer.id, buyer]
        ]);
        const spend = 1e9;
        const order: InvestmentOrder = { asset: 'bitcoin', type: 'market', side: 'buy', amount: spend };
        const result = executeMarketOrder(buyer, order, macro, companies);
        expect(result.success).toBe(true);
        expect(result.quantity).toBe(1);
        expect(macro.assetPrices.bitcoin).toBe(spend * (1 - BTC_TRADE_FEE_RATE));
        expect(Number.isFinite(macro.assetPrices.bitcoin)).toBe(true);
    });

    it('large buy (≥ threshold BTC) moves spot via impact only, matching post-impact formula', () => {
        const btcPrice = 50_000;
        const company = makeCompany({ cash: 1e15 });
        const macro = makeMacro({
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: btcPrice, realEstate: 300_000 }
        });
        const companies = new Map<string, Company>([[company.id, company]]);
        const buyAmount = LARGE_BTC_TRADE_THRESHOLD * 1.5 * btcPrice;
        const order: InvestmentOrder = { asset: 'bitcoin', type: 'market', side: 'buy', amount: buyAmount };
        const result = executeMarketOrder(company, order, macro, companies);
        expect(result.success).toBe(true);
        expect(result.quantity).toBeGreaterThanOrEqual(LARGE_BTC_TRADE_THRESHOLD);
        const fullImpact = 1.5 * BTC_TRADE_IMPACT_PER_THRESHOLD;
        const postImpact = fullImpact * (1 - BTC_PRE_TRADE_IMPACT_FRACTION);
        const expected = btcPrice * (1 + postImpact);
        expect(macro.assetPrices.bitcoin).toBeGreaterThanOrEqual(expected * 0.995);
        expect(macro.assetPrices.bitcoin).toBeLessThanOrEqual(expected * 1.12);
    });

    it('large sell reduces spot with bounded impact', () => {
        const btcPrice = 50_000;
        const qty = 12_000;
        const company = makeCompany({
            cash: 0,
            portfolio: { ...createEmptyPortfolio(), bitcoin: qty }
        });
        const macro = makeMacro({
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: btcPrice, realEstate: 300_000 }
        });
        const companies = new Map<string, Company>([[company.id, company]]);
        const order: InvestmentOrder = { asset: 'bitcoin', type: 'market', side: 'sell', amount: qty };
        const result = executeMarketOrder(company, order, macro, companies);
        expect(result.success).toBe(true);
        expect(macro.assetPrices.bitcoin).toBeLessThan(btcPrice);
        expect(macro.assetPrices.bitcoin).toBeGreaterThanOrEqual(0.01);
    });

    it('large buy bumps btcFlowPremiumAnnual on fiat standard', () => {
        const btcPrice = 50_000;
        const company = makeCompany({ cash: 1e15 });
        const macro = makeMacro({
            monetaryStandard: 'fiat',
            btcFlowPremiumAnnual: 0,
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: btcPrice, realEstate: 300_000 }
        });
        const companies = new Map<string, Company>([[company.id, company]]);
        const buyAmount = LARGE_BTC_TRADE_THRESHOLD * 1.2 * btcPrice;
        const order: InvestmentOrder = { asset: 'bitcoin', type: 'market', side: 'buy', amount: buyAmount };
        const result = executeMarketOrder(company, order, macro, companies);
        expect(result.success).toBe(true);
        expect(macro.btcFlowPremiumAnnual).not.toBe(0);
        expect(Math.abs(macro.btcFlowPremiumAnnual!)).toBeLessThanOrEqual(0.29);
    });

    it('rejects BTC buy when monetary standard is bitcoin', () => {
        const company = makeCompany({ cash: 1e15 });
        const macro = makeMacro({ monetaryStandard: 'bitcoin' });
        const companies = new Map<string, Company>([[company.id, company]]);
        const order: InvestmentOrder = { asset: 'bitcoin', type: 'market', side: 'buy', amount: 1_000_000 };
        const result = executeMarketOrder(company, order, macro, companies);
        expect(result.success).toBe(false);
        expect(result.reason).toBe('bitcoin_standard_buy_blocked');
    });
});

describe('executeImmediateAssetTrade — sequential BTC buys (regression)', () => {
    it('two moderate-scarcity buys compound spot upward but stay within per-step cap multiples', () => {
        const supply = BTC_AVAILABLE_SUPPLY;
        const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const holdEach = Math.floor(maxGameHoldings * 0.3);
        const a = makeCompany({
            id: 'a',
            founderId: 'a',
            cash: 0,
            portfolio: { ...createEmptyPortfolio(), bitcoin: holdEach }
        });
        const b = makeCompany({
            id: 'b',
            founderId: 'b',
            cash: 0,
            portfolio: { ...createEmptyPortfolio(), bitcoin: holdEach }
        });
        const c1 = makeCompany({
            id: 'c1',
            founderId: 'c1',
            cash: 1e15,
            portfolio: { ...createEmptyPortfolio(), bitcoin: 0 }
        });
        const c2 = makeCompany({
            id: 'c2',
            founderId: 'c2',
            cash: 1e15,
            portfolio: { ...createEmptyPortfolio(), bitcoin: 0 }
        });
        const macro = makeMacro({ btcCirculatingSupply: supply });
        const initial = macro.assetPrices.bitcoin!;
        const companies = new Map<string, Company>([
            [a.id, a],
            [b.id, b],
            [c1.id, c1],
            [c2.id, c2]
        ]);
        const r1 = executeImmediateAssetTrade(c1, 'buy', 'bitcoin', 80_000_000, macro, companies);
        expect(r1.success).toBe(true);
        const after1 = macro.assetPrices.bitcoin!;
        expect(after1).toBeGreaterThan(initial);
        expect(after1).toBeLessThanOrEqual(initial * BTC_SMALL_BUY_SPOT_SYNC_CAP_MULT);

        const r2 = executeImmediateAssetTrade(c2, 'buy', 'bitcoin', 80_000_000, macro, companies);
        expect(r2.success).toBe(true);
        const after2 = macro.assetPrices.bitcoin!;
        expect(after2).toBeGreaterThanOrEqual(after1);
        expect(after2).toBeLessThanOrEqual(after1 * BTC_SMALL_BUY_SPOT_SYNC_CAP_MULT);
        expect(after2).toBeLessThan(initial * BTC_SMALL_BUY_SPOT_SYNC_CAP_MULT ** 3);
    });
});
