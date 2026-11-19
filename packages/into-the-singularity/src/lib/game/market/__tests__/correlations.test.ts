import { describe, it, expect } from 'vitest';
import { normalRandom, generateCorrelatedShock, getAssetCorrelation, updateCorrelationState } from '../correlations';
import type { MacroState } from '#lib/game/types.js';
import type { TradableAsset } from '#lib/game/types/events/index.js';

function makeMacro(overrides: Partial<MacroState> = {}): MacroState {
    return {
        fearIndex: 50,
        inflationRate: 0.03,
        marketStress: 0,
        assetCorrelations: {
            stockBond: -0.3,
            stockGold: -0.2,
            stockBitcoin: 0.4,
            stockRealEstate: 0.6,
            bondGold: 0.3,
            bondBitcoin: -0.2,
            bondRealEstate: -0.4,
            goldBitcoin: 0.1,
            goldRealEstate: 0,
            bitcoinRealEstate: 0.1
        },
        ...overrides
    } as MacroState;
}

describe('correlations - normalRandom', () => {
    it('sample mean is near 0 and variance near 1', () => {
        const samples: number[] = [];
        for (let i = 0; i < 10_000; i++) {
            samples.push(normalRandom());
        }
        const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
        const variance = samples.reduce((sum, x) => sum + (x - mean) * (x - mean), 0) / samples.length;
        expect(Math.abs(mean)).toBeLessThan(0.1);
        expect(Math.abs(variance - 1)).toBeLessThan(0.1);
    });
});

describe('correlations - generateCorrelatedShock', () => {
    it('returns independent shock when referenceAsset or referenceShock is null', () => {
        const vol = 0.01;
        const result = generateCorrelatedShock('gold', null, null, 0.5, vol);
        expect(typeof result).toBe('number');
        expect(Number.isFinite(result)).toBe(true);
    });

    it('scales by volatility', () => {
        const vol = 2;
        const saved = Math.random;
        Math.random = () => 0.5;
        try {
            const r = generateCorrelatedShock('gold', null, null, 0, vol);
            expect(Math.abs(r)).toBeGreaterThan(0);
        } finally {
            Math.random = saved;
        }
    });
});

describe('correlations - getAssetCorrelation', () => {
    it('returns stored correlation for known pair (stock_index, bond_index)', () => {
        const macro = makeMacro();
        const r = getAssetCorrelation('stock_index', 'bond_index', macro);
        expect(r).toBe(-0.3);
    });

    it('returns 0 for same asset pair', () => {
        const macro = makeMacro();
        const r = getAssetCorrelation('stock_index', 'stock_index', macro);
        expect(r).toBe(0);
    });

    it('order of assets does not matter', () => {
        const macro = makeMacro();
        expect(getAssetCorrelation('gold', 'stock_index', macro)).toBe(-0.2);
        expect(getAssetCorrelation('stock_index', 'gold', macro)).toBe(-0.2);
    });

    const distinctPairs: [TradableAsset, TradableAsset, keyof MacroState['assetCorrelations']][] = [
        ['stock_index', 'bond_index', 'stockBond'],
        ['stock_index', 'gold', 'stockGold'],
        ['stock_index', 'bitcoin', 'stockBitcoin'],
        ['stock_index', 'real_estate', 'stockRealEstate'],
        ['bond_index', 'gold', 'bondGold'],
        ['bond_index', 'bitcoin', 'bondBitcoin'],
        ['bond_index', 'real_estate', 'bondRealEstate'],
        ['gold', 'bitcoin', 'goldBitcoin'],
        ['gold', 'real_estate', 'goldRealEstate'],
        ['bitcoin', 'real_estate', 'bitcoinRealEstate']
    ];

    it.each(distinctPairs)('maps pair %s/%s to macro.assetCorrelations.%s', (a, b, correlationKey) => {
        const macro = makeMacro({
            assetCorrelations: {
                stockBond: 0.11,
                stockGold: 0.12,
                stockBitcoin: 0.13,
                stockRealEstate: 0.14,
                bondGold: 0.15,
                bondBitcoin: 0.16,
                bondRealEstate: 0.17,
                goldBitcoin: 0.18,
                goldRealEstate: 0.19,
                bitcoinRealEstate: 0.21
            }
        });
        const expected = macro.assetCorrelations[correlationKey];
        expect(getAssetCorrelation(a, b, macro)).toBe(expected);
        expect(getAssetCorrelation(b, a, macro)).toBe(expected);
    });
});

describe('correlations - updateCorrelationState', () => {
    it('isCorrelationBreakdown is true when fear > 70 and inflation > 0.06', () => {
        const macro = makeMacro({ fearIndex: 75, inflationRate: 0.08 });
        const { isCorrelationBreakdown } = updateCorrelationState(macro);
        expect(isCorrelationBreakdown).toBe(true);
    });

    it('isCorrelationBreakdown is false when fear <= 70', () => {
        const macro = makeMacro({ fearIndex: 70, inflationRate: 0.1 });
        const { isCorrelationBreakdown } = updateCorrelationState(macro);
        expect(isCorrelationBreakdown).toBe(false);
    });

    it('isCorrelationBreakdown is false when inflation <= 0.06', () => {
        const macro = makeMacro({ fearIndex: 80, inflationRate: 0.05 });
        const { isCorrelationBreakdown } = updateCorrelationState(macro);
        expect(isCorrelationBreakdown).toBe(false);
    });
});
