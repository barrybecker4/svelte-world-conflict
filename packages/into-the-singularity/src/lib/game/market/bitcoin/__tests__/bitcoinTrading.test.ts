import { describe, it, expect } from 'vitest';
import type { Company, MacroState } from '$lib/game/types';
import {
    getTotalBitcoinHeld,
    getBtcSupplyInfo,
    applyBtcScarcityPricing,
    applyLargeBtcTradeImpact,
    computeBtcTradeImpact
} from '../bitcoinTrading';
import { LARGE_BTC_TRADE_THRESHOLD } from '$lib/game/constants/gameConstants';
import { createEmptyPortfolio } from '../../investments';
import {
    BTC_AVAILABLE_SUPPLY,
    EXTERNAL_BTC_HOLDING_FRACTION,
    BTC_LIQUIDITY_FLOOR
} from '$lib/game/constants/gameConstants';

function makeCompany(overrides: Partial<Company>): Company {
    return {
        id: 'c1',
        name: 'Test',
        founderId: 'p1',
        industry: 'ai_ml',
        location: 'san_francisco',
        status: 'active',
        portfolio: createEmptyPortfolio(),
        ...overrides
    } as Company;
}

function makeMacro(overrides: Partial<MacroState> = {}): MacroState {
    return {
        btcCirculatingSupply: BTC_AVAILABLE_SUPPLY,
        assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50_000, realEstate: 300_000 },
        ...overrides
    } as MacroState;
}

describe('getTotalBitcoinHeld', () => {
    it('returns 0 for empty companies', () => {
        const companies = new Map<string, Company>();
        expect(getTotalBitcoinHeld(companies)).toBe(0);
    });

    it('sums bitcoin across companies', () => {
        const c1 = makeCompany({ portfolio: { ...createEmptyPortfolio(), bitcoin: 100 } });
        const c2 = makeCompany({ id: 'c2', founderId: 'p2', portfolio: { ...createEmptyPortfolio(), bitcoin: 50 } });
        const companies = new Map([
            ['c1', c1],
            ['c2', c2]
        ]);
        expect(getTotalBitcoinHeld(companies)).toBe(150);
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
        expect(info.available).toBe(maxGameHoldings - held);
    });

    it('floors available at BTC_LIQUIDITY_FLOOR when supply exhausted', () => {
        const supply = BTC_AVAILABLE_SUPPLY;
        const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const company = makeCompany({ portfolio: { ...createEmptyPortfolio(), bitcoin: maxGameHoldings } });
        const companies = new Map([['c1', company]]);
        const macro = makeMacro({ btcCirculatingSupply: supply });
        const info = getBtcSupplyInfo(macro, companies);
        expect(info.totalHeld).toBe(maxGameHoldings);
        expect(info.available).toBe(BTC_LIQUIDITY_FLOOR);
    });
});

describe('applyBtcScarcityPricing', () => {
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
});
