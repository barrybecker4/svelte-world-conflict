import { describe, expect, it } from 'vitest';
import type { GameState } from '#lib/game/types.js';
import { applyBitcoinStandardToNominalAmount } from '../workforce/bitcoinNumeraireMultiplier';

function fiatMacro(): GameState['macro'] {
    return { monetaryStandard: 'fiat' } as GameState['macro'];
}

function btcMacro(overrides: Partial<GameState['macro']> = {}): GameState['macro'] {
    return {
        monetaryStandard: 'bitcoin',
        btcPerDollarAtTransition: 0.00002,
        btcDeflationRate: 0,
        yearsOnBtcStandard: 0,
        assetPrices: { bitcoin: 50000, stockIndex: 1, bondIndex: 1, gold: 1, realEstate: 1 },
        ...overrides
    } as GameState['macro'];
}

describe('applyBitcoinStandardToNominalAmount', () => {
    it('returns nominal unchanged when not on Bitcoin standard', () => {
        expect(applyBitcoinStandardToNominalAmount(fiatMacro(), 100)).toBe(100);
    });

    it('uses btcPerDollarAtTransition when set', () => {
        expect(applyBitcoinStandardToNominalAmount(btcMacro(), 100)).toBe(100 * 0.00002);
    });

    it('falls back to inverse asset price when transition rate missing', () => {
        const m = btcMacro({ btcPerDollarAtTransition: 0 });
        expect(applyBitcoinStandardToNominalAmount(m, 100)).toBe(100 * (1 / 50000));
    });

    it('applies deflation factor when yearsOnBtcStandard > 0', () => {
        const m = btcMacro({ btcDeflationRate: 0.1, yearsOnBtcStandard: 2 });
        const base = 100 * 0.00002;
        expect(applyBitcoinStandardToNominalAmount(m, 100)).toBeCloseTo(base * 0.9 * 0.9);
    });
});
