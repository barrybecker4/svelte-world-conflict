import { describe, it, expect } from 'vitest';
import { getBitcoinAnnualVolatility, VOLATILITY_CLUSTER_DAYS } from '../bitcoinVolatility';
import type { MacroState } from '#lib/game/types.js';

function makeMacro(overrides: Partial<MacroState> = {}): MacroState {
    return {
        bitcoinAdoption: 0,
        ...overrides
    } as MacroState;
}

describe('getBitcoinAnnualVolatility', () => {
    it('returns base volatility when adoption is 0', () => {
        const macro = makeMacro({ bitcoinAdoption: 0 });
        expect(getBitcoinAnnualVolatility(macro, 0.6)).toBe(0.6);
    });

    it('returns half base when adoption is 100', () => {
        const macro = makeMacro({ bitcoinAdoption: 100 });
        expect(getBitcoinAnnualVolatility(macro, 0.6)).toBe(0.3);
    });

    it('scales linearly with adoption', () => {
        const macro50 = makeMacro({ bitcoinAdoption: 50 });
        const vol50 = getBitcoinAnnualVolatility(macro50, 0.6);
        expect(vol50).toBeCloseTo(0.45, 10);
    });
});

describe('VOLATILITY_CLUSTER_DAYS', () => {
    it('matches updater large-move BTC cluster duration', () => {
        expect(VOLATILITY_CLUSTER_DAYS).toBe(14);
    });
});
