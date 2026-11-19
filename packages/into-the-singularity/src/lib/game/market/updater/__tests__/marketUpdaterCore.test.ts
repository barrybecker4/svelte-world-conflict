import { describe, it, expect, vi, afterEach } from 'vitest';
import type { MacroState } from '#lib/game/types.js';
import { computeNewPrice, type SingleAssetContext } from '../priceComputation';
import { bondDurationMultiplier, blendBitcoinSpotAgainstNew } from '../singleAssetDailyReturn';
import {
    applyBitcoinNegativeShockCap,
    getNegativeShockCapForPriceRatio,
    getNegativeShockCapAboveBaseline
} from '../bitcoinShockCaps';
import { getEffectiveDailyVolatility } from '../dailyVolatility';
import { triggerVolatilityCluster, applyTailEvent } from '../tailAndCluster';
import { ASSET_CONFIGS } from '../../config';
import * as correlations from '../../correlations';

function minimalMacro(overrides: Partial<MacroState> = {}): MacroState {
    return {
        monetaryStandard: 'fiat',
        cumulativeInflation: 0,
        initialBitcoinPrice: 80_000,
        inflationRate: 0.03,
        fearIndex: 20,
        bitcoinAdoption: 10,
        assetPrices: {
            stockIndex: 5000,
            bondIndex: 100,
            gold: 2000,
            bitcoin: 80_000,
            realEstate: 400
        },
        ...overrides
    } as MacroState;
}

const ctxNoBondMove: SingleAssetContext = {
    interestRateChange: 0,
    isCorrelationBreakdown: false,
    correlationShock: 0,
    stockReferenceShock: 0
};

afterEach(() => {
    vi.restoreAllMocks();
});

describe('computeNewPrice', () => {
    it('scales non-bond by return, shock, burst and clamps to minAssetPrice', () => {
        const p = computeNewPrice(100, 0.01, -0.02, 1.5, 1, 'gold', 0.05);
        expect(p).toBe(Math.max(0.05, 100 * 1.01 * 0.98 * 1.5));
    });

    it('applies bond multiplier and MIN_BOND_PRICE floor then minAssetPrice', () => {
        const current = 100;
        const p = computeNewPrice(current, 0, 0, 1, 0.95, 'bond_index', 0.01);
        expect(p).toBe(Math.max(0.01, Math.max(10, current * 0.95)));
        const floored = computeNewPrice(8, 0, 0, 1, 1, 'bond_index', 0.01);
        expect(floored).toBe(10);
    });
});

describe('bondDurationMultiplier', () => {
    it('returns 1 for non-bond', () => {
        expect(bondDurationMultiplier('gold', { ...ctxNoBondMove, interestRateChange: 0.01 })).toBe(1);
    });

    it('returns 1 when interest rate change is zero', () => {
        expect(bondDurationMultiplier('bond_index', ctxNoBondMove)).toBe(1);
    });

    it('applies duration to bond when rate changes', () => {
        const ctx = { ...ctxNoBondMove, interestRateChange: 0.01 };
        expect(bondDurationMultiplier('bond_index', ctx)).toBeCloseTo(1 - 0.01 * 7, 10);
    });
});

describe('getNegativeShockCapForPriceRatio', () => {
    it('returns crash cap below 0.2', () => {
        expect(getNegativeShockCapForPriceRatio(0.19)).toBe(-0.005);
    });

    it('returns deeply depressed cap between 0.2 and 0.5', () => {
        expect(getNegativeShockCapForPriceRatio(0.3)).toBe(-0.01);
    });

    it('returns below-baseline cap at 0.5 and above', () => {
        expect(getNegativeShockCapForPriceRatio(0.5)).toBe(-0.02);
        expect(getNegativeShockCapForPriceRatio(0.9)).toBe(-0.02);
    });
});

describe('applyBitcoinNegativeShockCap', () => {
    it('returns shock unchanged when price is undefined', () => {
        const macro = minimalMacro();
        expect(applyBitcoinNegativeShockCap(-0.05, macro, undefined)).toBe(-0.05);
    });

    it('returns shock unchanged under bitcoin standard', () => {
        const macro = minimalMacro({ monetaryStandard: 'bitcoin' });
        expect(applyBitcoinNegativeShockCap(-0.05, macro, 10_000)).toBe(-0.05);
    });

    it('returns shock unchanged when shock is non-negative', () => {
        const macro = minimalMacro();
        expect(applyBitcoinNegativeShockCap(0.01, macro, 10_000)).toBe(0.01);
    });

    it('floors negative shock when below inflation-adjusted baseline', () => {
        const macro = minimalMacro({
            monetaryStandard: 'fiat',
            cumulativeInflation: 0,
            initialBitcoinPrice: 100_000,
            assetPrices: { ...minimalMacro().assetPrices, bitcoin: 30_000 } as MacroState['assetPrices']
        });
        const shock = -0.08;
        const capped = applyBitcoinNegativeShockCap(shock, macro, 30_000);
        expect(capped).toBeGreaterThan(shock);
        expect(capped).toBe(getNegativeShockCapForPriceRatio(0.3));
    });

    it('floors negative shock when far above baseline (bubble path)', () => {
        const macro = minimalMacro({
            monetaryStandard: 'fiat',
            cumulativeInflation: 0,
            initialBitcoinPrice: 100_000
        });
        const shock = -0.09;
        const capped = applyBitcoinNegativeShockCap(shock, macro, 800_000);
        expect(capped).toBeGreaterThan(shock);
        expect(capped).toBe(getNegativeShockCapAboveBaseline(8)!);
    });

    it('does not cap negative shock when above baseline but below 3x', () => {
        const macro = minimalMacro({
            monetaryStandard: 'fiat',
            cumulativeInflation: 0,
            initialBitcoinPrice: 100_000
        });
        expect(applyBitcoinNegativeShockCap(-0.06, macro, 250_000)).toBe(-0.06);
    });
});

describe('getNegativeShockCapAboveBaseline', () => {
    it('returns null below 3x baseline', () => {
        expect(getNegativeShockCapAboveBaseline(1)).toBeNull();
        expect(getNegativeShockCapAboveBaseline(2.9)).toBeNull();
    });

    it('returns moderate cap between 3x and 6x', () => {
        expect(getNegativeShockCapAboveBaseline(3)).toBe(-0.038);
        expect(getNegativeShockCapAboveBaseline(5.9)).toBe(-0.038);
    });

    it('returns stretched cap between 6x and 12x', () => {
        expect(getNegativeShockCapAboveBaseline(6)).toBe(-0.024);
        expect(getNegativeShockCapAboveBaseline(11)).toBe(-0.024);
    });

    it('returns extreme cap at 12x and beyond', () => {
        expect(getNegativeShockCapAboveBaseline(12)).toBe(-0.017);
        expect(getNegativeShockCapAboveBaseline(100)).toBe(-0.017);
    });
});

describe('getEffectiveDailyVolatility', () => {
    it('decrements gold cluster remaining once per call and scales volatility', () => {
        const macro = minimalMacro({ goldVolatilityClusterRemaining: 2 });
        const baseDaily = ASSET_CONFIGS.gold.volatility / Math.sqrt(365);
        const v = getEffectiveDailyVolatility('gold', ASSET_CONFIGS.gold, macro);
        expect(v).toBeCloseTo(baseDaily * 1.5, 10);
        expect(macro.goldVolatilityClusterRemaining).toBe(1);
    });

    it('does not write gold cluster fields when cluster inactive', () => {
        const macro = minimalMacro({ goldVolatilityClusterRemaining: undefined });
        getEffectiveDailyVolatility('gold', ASSET_CONFIGS.gold, macro);
        expect(macro.goldVolatilityClusterRemaining).toBeUndefined();
    });

    it('decrements bitcoin cluster separately from gold', () => {
        const macro = minimalMacro({
            bitcoinVolatilityClusterRemaining: 1,
            goldVolatilityClusterRemaining: 5
        });
        getEffectiveDailyVolatility('bitcoin', ASSET_CONFIGS.bitcoin, macro, 80_000);
        expect(macro.bitcoinVolatilityClusterRemaining).toBe(0);
        expect(macro.goldVolatilityClusterRemaining).toBe(5);
    });

    it('reduces BTC annual vol when price is far below baseline in fiat', () => {
        const macro = minimalMacro({
            monetaryStandard: 'fiat',
            cumulativeInflation: 0,
            initialBitcoinPrice: 100_000
        });
        const config = { ...ASSET_CONFIGS.bitcoin, volatility: 0.5 };
        const high = getEffectiveDailyVolatility('bitcoin', config, macro, 90_000);
        const low = getEffectiveDailyVolatility('bitcoin', config, macro, 50_000);
        expect(low).toBeLessThan(high);
    });
});

describe('blendBitcoinSpotAgainstNew', () => {
    it('uses stronger spot weight when deeply below baseline in fiat', () => {
        const macro = minimalMacro({
            monetaryStandard: 'fiat',
            cumulativeInflation: 0,
            initialBitcoinPrice: 100_000
        });
        const shallow = blendBitcoinSpotAgainstNew(macro, 60_000, 70_000, 0.01);
        const deep = blendBitcoinSpotAgainstNew(macro, 40_000, 70_000, 0.01);
        expect(deep).toBeLessThan(shallow);
    });
});

describe('triggerVolatilityCluster', () => {
    it('sets gold remaining days', () => {
        const macro = minimalMacro();
        triggerVolatilityCluster(macro, 'gold', 10);
        expect(macro.goldVolatilityClusterRemaining).toBe(7);
        expect(macro.bitcoinVolatilityClusterRemaining).toBeUndefined();
    });

    it('sets bitcoin remaining from argument', () => {
        const macro = minimalMacro();
        triggerVolatilityCluster(macro, 'bitcoin', 14);
        expect(macro.bitcoinVolatilityClusterRemaining).toBe(14);
    });
});

describe('applyTailEvent', () => {
    it('returns base shock when tail does not fire', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.5);
        vi.spyOn(correlations, 'normalRandom').mockReturnValue(0);
        const macro = minimalMacro({ fearIndex: 20 });
        expect(applyTailEvent(0.02, macro, 0.03)).toBe(0.02);
    });

    it('replaces shock when tail fires with negative bias under fear', () => {
        vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.5);
        vi.spyOn(correlations, 'normalRandom').mockReturnValue(1);
        const macro = minimalMacro({ fearIndex: 70 });
        const dailyVol = 0.02;
        const result = applyTailEvent(0.001, macro, dailyVol);
        expect(result).toBeCloseTo(-1 * 1 * dailyVol * 3, 10);
    });
});
