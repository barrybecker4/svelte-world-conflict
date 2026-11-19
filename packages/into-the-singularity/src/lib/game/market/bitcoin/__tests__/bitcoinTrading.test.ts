import { describe, it, expect } from 'vitest';
import type { Company, MacroState } from '#lib/game/types.js';
import {
    getTotalBitcoinHeld,
    getBtcSupplyInfo,
    applyBtcScarcityPricing,
    applyLargeBtcTradeImpact,
    computeBtcTradeImpact,
    getBtcEffectiveBasePriceForBuy
} from '../bitcoinTrading';
import { LARGE_BTC_TRADE_THRESHOLD } from '#lib/game/constants/gameConstants.js';
import { createEmptyPortfolio } from '../../investments';
import {
    BTC_AVAILABLE_SUPPLY,
    EXTERNAL_BTC_HOLDING_FRACTION,
    BTC_LIQUIDITY_FLOOR,
    BTC_MIN_FILL_WHEN_EXHAUSTED,
    BTC_MAX_TRADE_IMPACT
} from '#lib/game/constants/gameConstants.js';
import { makeBtcTradingCompany, makeBtcTradingMacro } from './fixtures';

function makeCompany(overrides: Partial<Company>): Company {
    return makeBtcTradingCompany(overrides);
}

function makeMacro(overrides: Partial<MacroState> = {}): MacroState {
    return makeBtcTradingMacro(overrides);
}

describe('getTotalBitcoinHeld', () => {
    it('returns 0 for empty companies', () => {
        const companies = new Map<string, Company>();
        expect(getTotalBitcoinHeld(companies)).toBe(0);
    });

    it('sums in-game bitcoin across companies', () => {
        const c1 = makeCompany({ portfolio: { ...createEmptyPortfolio(), bitcoin: 100 } });
        const c2 = makeCompany({ id: 'c2', founderId: 'p2', portfolio: { ...createEmptyPortfolio(), bitcoin: 50 } });
        const companies = new Map([
            ['c1', c1],
            ['c2', c2]
        ]);
        expect(getTotalBitcoinHeld(companies)).toBe(150);
    });

    it('ignores supply-reserved preset treasury bitcoin', () => {
        const c1 = makeCompany({
            portfolio: { ...createEmptyPortfolio(), bitcoin: 800_000 },
            portfolioBtcExcludedFromInGameSupply: 800_000
        });
        const c2 = makeCompany({
            id: 'c2',
            founderId: 'p2',
            portfolio: { ...createEmptyPortfolio(), bitcoin: 25 }
        });
        expect(
            getTotalBitcoinHeld(
                new Map([
                    ['c1', c1],
                    ['c2', c2]
                ])
            )
        ).toBe(25);
    });
});

describe('getBtcSupplyInfo', () => {
    it('returns available = maxGameHoldings when no one holds BTC', () => {
        const supply = BTC_AVAILABLE_SUPPLY;
        const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const companies = new Map<string, Company>();
        const macro = makeMacro({ btcCirculatingSupply: supply });
        const info = getBtcSupplyInfo(macro, companies);
        expect(info.maxGameHoldings).toBe(maxGameHoldings);
        expect(info.totalHeld).toBe(0);
        expect(info.treasuryExcludedBtc).toBe(0);
        expect(info.scarcityDenom).toBe(maxGameHoldings);
        expect(info.available).toBe(maxGameHoldings);
    });

    it('reduces available by totalHeld', () => {
        const supply = BTC_AVAILABLE_SUPPLY;
        const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const held = 1_000_000;
        const company = makeCompany({ portfolio: { ...createEmptyPortfolio(), bitcoin: held } });
        const companies = new Map([['c1', company]]);
        const macro = makeMacro({ btcCirculatingSupply: supply });
        const info = getBtcSupplyInfo(macro, companies);
        expect(info.totalHeld).toBe(held);
        expect(info.scarcityDenom).toBe(maxGameHoldings);
        expect(info.available).toBe(maxGameHoldings - held);
    });

    it('does not treat supply-reserved BTC as held for availability math', () => {
        const supply = BTC_AVAILABLE_SUPPLY;
        const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const company = makeCompany({
            portfolio: { ...createEmptyPortfolio(), bitcoin: 1_000_000 },
            portfolioBtcExcludedFromInGameSupply: 1_000_000
        });
        const companies = new Map([['c1', company]]);
        const macro = makeMacro({ btcCirculatingSupply: supply });
        const info = getBtcSupplyInfo(macro, companies);
        expect(info.totalHeld).toBe(0);
        expect(info.treasuryExcludedBtc).toBe(1_000_000);
        expect(info.scarcityDenom).toBe(maxGameHoldings + 1_000_000);
        expect(info.available).toBe(maxGameHoldings + 1_000_000);
    });

    it('floors available at BTC_LIQUIDITY_FLOOR when countable holdings fill allocable slice', () => {
        const supply = BTC_AVAILABLE_SUPPLY;
        const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const company = makeCompany({ portfolio: { ...createEmptyPortfolio(), bitcoin: maxGameHoldings } });
        const companies = new Map([['c1', company]]);
        const macro = makeMacro({ btcCirculatingSupply: supply });
        const info = getBtcSupplyInfo(macro, companies);
        expect(info.totalHeld).toBe(maxGameHoldings);
        expect(info.scarcityDenom).toBe(maxGameHoldings);
        expect(info.available).toBe(BTC_LIQUIDITY_FLOOR);
    });

    it('extra on-float BTC from a partial treasury still consumes allocable slice', () => {
        const supply = BTC_AVAILABLE_SUPPLY;
        const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const excluded = 500_000;
        const heldOnFloat = 100_000;
        const company = makeCompany({
            portfolio: { ...createEmptyPortfolio(), bitcoin: excluded + heldOnFloat },
            portfolioBtcExcludedFromInGameSupply: excluded
        });
        const companies = new Map([['c1', company]]);
        const macro = makeMacro({ btcCirculatingSupply: supply });
        const info = getBtcSupplyInfo(macro, companies);
        expect(info.totalHeld).toBe(heldOnFloat);
        expect(info.scarcityDenom).toBe(maxGameHoldings + excluded);
        expect(info.available).toBe(maxGameHoldings + excluded - heldOnFloat);
    });
});

describe('applyBtcScarcityPricing', () => {
    it('treats fully supply-reserved corporate treasury as abundant float for scarcity pricing', () => {
        const supply = BTC_AVAILABLE_SUPPLY;
        const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const treasury = maxGameHoldings * 2;
        const company = makeCompany({
            portfolio: { ...createEmptyPortfolio(), bitcoin: treasury },
            portfolioBtcExcludedFromInGameSupply: treasury
        });
        const companies = new Map([['c1', company]]);
        const macro = makeMacro({ btcCirculatingSupply: supply });
        const basePrice = 50_000;
        const orderAmount = 1_000_000;
        const { price, quantity } = applyBtcScarcityPricing(basePrice, orderAmount, macro, companies);
        expect(price).toBe(basePrice);
        expect(quantity).toBe(orderAmount / basePrice);
    });

    it('returns base price and full quantity when utilization is 0', () => {
        const companies = new Map<string, Company>();
        const macro = makeMacro();
        const basePrice = 50_000;
        const orderAmount = 1_000_000;
        const { price, quantity } = applyBtcScarcityPricing(basePrice, orderAmount, macro, companies);
        expect(price).toBe(basePrice);
        expect(quantity).toBe(orderAmount / basePrice);
    });

    it('increases price and caps quantity when utilization is high', () => {
        const supply = BTC_AVAILABLE_SUPPLY;
        const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const company = makeCompany({
            portfolio: { ...createEmptyPortfolio(), bitcoin: maxGameHoldings * 0.9 }
        });
        const companies = new Map([['c1', company]]);
        const macro = makeMacro({ btcCirculatingSupply: supply });
        const basePrice = 50_000;
        const { price, quantity } = applyBtcScarcityPricing(basePrice, 1e9, macro, companies);
        expect(price).toBeGreaterThan(basePrice);
        expect(quantity).toBeLessThanOrEqual(1e9 / basePrice);
    });

    it('large order gets worse execution than small order when supply is abundant (order-size impact)', () => {
        const companies = new Map<string, Company>();
        const macro = makeMacro({
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 80_000, realEstate: 300_000 }
        });
        const basePrice = 80_000;
        const smallOrderAmount = 800_000;
        const largeOrderAmount = 40_000_000_000;
        const small = applyBtcScarcityPricing(basePrice, smallOrderAmount, macro, companies);
        const large = applyBtcScarcityPricing(basePrice, largeOrderAmount, macro, companies);
        expect(small.price).toBe(basePrice);
        expect(large.price).toBeGreaterThan(basePrice);
        const largeWouldGetAtBase = largeOrderAmount / basePrice;
        expect(large.quantity).toBeLessThan(largeWouldGetAtBase * 0.9);
    });

    it('applies min fill when exhausted and fractional quantity', () => {
        const supply = BTC_AVAILABLE_SUPPLY;
        const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const whale = makeCompany({
            portfolio: { ...createEmptyPortfolio(), bitcoin: maxGameHoldings }
        });
        const companies = new Map([['w', whale]]);
        const macro = makeMacro({ btcCirculatingSupply: supply });
        const basePrice = 50_000;
        const { price, quantity } = applyBtcScarcityPricing(basePrice, 500, macro, companies);
        expect(quantity).toBe(BTC_MIN_FILL_WHEN_EXHAUSTED);
        expect(price * quantity).toBe(500);
    });
});

describe('applyLargeBtcTradeImpact', () => {
    it('does not change price when quantity below threshold', () => {
        const companies = new Map<string, Company>();
        const macro = makeMacro({
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50_000, realEstate: 300_000 }
        });
        const before = macro.assetPrices.bitcoin;
        applyLargeBtcTradeImpact('buy', 100, macro, companies);
        expect(macro.assetPrices.bitcoin).toBe(before);
    });

    it('increases price on large buy', () => {
        const company = makeCompany({ cash: 1e15 });
        const companies = new Map([['c1', company]]);
        const macro = makeMacro({
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50_000, realEstate: 300_000 }
        });
        const before = macro.assetPrices.bitcoin;
        applyLargeBtcTradeImpact('buy', 2000, macro, companies);
        expect(macro.assetPrices.bitcoin).toBeGreaterThan(before);
    });

    it('decreases price on large sell', () => {
        const company = makeCompany({ portfolio: { ...createEmptyPortfolio(), bitcoin: 20_000 } });
        const companies = new Map([['c1', company]]);
        const macro = makeMacro({
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50_000, realEstate: 300_000 }
        });
        const before = macro.assetPrices.bitcoin;
        applyLargeBtcTradeImpact('sell', 5000, macro, companies);
        expect(macro.assetPrices.bitcoin).toBeLessThan(before);
        expect(macro.assetPrices.bitcoin).toBeGreaterThanOrEqual(0.01);
    });
});

describe('computeBtcTradeImpact', () => {
    it('returns 0 when quantity is strictly below LARGE_BTC_TRADE_THRESHOLD', () => {
        const companies = new Map<string, Company>();
        const macro = makeMacro();
        expect(computeBtcTradeImpact('buy', LARGE_BTC_TRADE_THRESHOLD - 1, macro, companies)).toBe(0);
        expect(computeBtcTradeImpact('sell', LARGE_BTC_TRADE_THRESHOLD - 1, macro, companies)).toBe(0);
    });

    it('is positive at exactly LARGE_BTC_TRADE_THRESHOLD', () => {
        const companies = new Map<string, Company>();
        const macro = makeMacro();
        expect(computeBtcTradeImpact('buy', LARGE_BTC_TRADE_THRESHOLD, macro, companies)).toBeGreaterThan(0);
        expect(computeBtcTradeImpact('sell', LARGE_BTC_TRADE_THRESHOLD, macro, companies)).toBeGreaterThan(0);
    });

    it('sell impact is non-decreasing when pre-trade holdings increase (utilization path)', () => {
        const macro = makeMacro();
        const qty = 2_000;
        const lowHeld = makeCompany({ portfolio: { ...createEmptyPortfolio(), bitcoin: 1_000 } });
        const highHeld = makeCompany({ portfolio: { ...createEmptyPortfolio(), bitcoin: 80_000 } });
        const lowImpact = computeBtcTradeImpact('sell', qty, macro, new Map([['c1', lowHeld]]));
        const highImpact = computeBtcTradeImpact('sell', qty, macro, new Map([['c1', highHeld]]));
        expect(highImpact).toBeGreaterThanOrEqual(lowImpact);
    });

    it('scales up when utilization exceeds BTC_UTILIZATION_IMPACT_BOOST_THRESHOLD', () => {
        const supply = BTC_AVAILABLE_SUPPLY;
        const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const highHeld = Math.floor(maxGameHoldings * 0.92);
        const company = makeCompany({ portfolio: { ...createEmptyPortfolio(), bitcoin: highHeld } });
        const companies = new Map([['c1', company]]);
        const macro = makeMacro({ btcCirculatingSupply: supply });
        const qty = 5_000;
        const lowHeld = 1000;
        const lowCompany = makeCompany({ portfolio: { ...createEmptyPortfolio(), bitcoin: lowHeld } });
        const lowCompanies = new Map([['c1', lowCompany]]);
        const highImpact = computeBtcTradeImpact('sell', qty, macro, companies);
        const lowImpact = computeBtcTradeImpact('sell', qty, macro, lowCompanies);
        expect(highImpact).toBeGreaterThan(lowImpact);
    });

    it('does not produce NaN for large buy when aggregate held is below trade size (utilization clamped)', () => {
        const companies = new Map<string, Company>();
        const macro = makeMacro();
        const qty = LARGE_BTC_TRADE_THRESHOLD * 3;
        const impact = computeBtcTradeImpact('buy', qty, macro, companies);
        expect(Number.isFinite(impact)).toBe(true);
        expect(impact).toBeGreaterThan(0);
        expect(impact).toBeLessThanOrEqual(BTC_MAX_TRADE_IMPACT);
    });
});

describe('getBtcEffectiveBasePriceForBuy', () => {
    it('returns basePrice unchanged when basePrice is zero or negative', () => {
        const companies = new Map<string, Company>();
        const macro = makeMacro();
        expect(getBtcEffectiveBasePriceForBuy(0, 1e12, macro, companies)).toBe(0);
        expect(getBtcEffectiveBasePriceForBuy(-100, 1e12, macro, companies)).toBe(-100);
    });

    it('returns base price when estimated quantity is below large-trade threshold', () => {
        const companies = new Map<string, Company>();
        const macro = makeMacro();
        const basePrice = 50_000;
        const spend = (LARGE_BTC_TRADE_THRESHOLD - 1) * basePrice;
        expect(getBtcEffectiveBasePriceForBuy(basePrice, spend, macro, companies)).toBe(basePrice);
    });

    it('raises effective base when spend implies quantity at large-trade threshold', () => {
        const companies = new Map<string, Company>();
        const macro = makeMacro();
        const basePrice = 50_000;
        const spend = LARGE_BTC_TRADE_THRESHOLD * basePrice;
        const effective = getBtcEffectiveBasePriceForBuy(basePrice, spend, macro, companies);
        expect(effective).toBeGreaterThan(basePrice);
    });
});
