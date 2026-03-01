import { describe, it, expect } from 'vitest';
import type { MacroState } from '$lib/game/types';
import { getPurchasingPowerMultiplier } from '$lib/game/company/purchasingPower';

function makeMacro(overrides: Partial<{
    monetaryStandard: 'fiat' | 'bitcoin' | 'transitional';
    cumulativeInflation: number;
    btcDeflationRate: number;
    yearsOnBtcStandard: number;
}> = {}): MacroState {
    return {
        monetaryStandard: 'fiat',
        cumulativeInflation: 0,
        btcDeflationRate: 0,
        yearsOnBtcStandard: 0,
        ...overrides
    } as MacroState;
}

describe('getPurchasingPowerMultiplier', () => {
    it('returns 1 for fiat with zero inflation', () => {
        const macro = makeMacro({ monetaryStandard: 'fiat', cumulativeInflation: 0 });
        expect(getPurchasingPowerMultiplier(macro)).toBe(1);
    });

    it('increases with cumulative inflation under fiat', () => {
        const base = makeMacro({ monetaryStandard: 'fiat', cumulativeInflation: 0 });
        const inflated = makeMacro({ monetaryStandard: 'fiat', cumulativeInflation: 0.5 });
        expect(getPurchasingPowerMultiplier(inflated)).toBe(1.5);
        expect(getPurchasingPowerMultiplier(inflated)).toBeGreaterThan(getPurchasingPowerMultiplier(base));
    });

    it('increases with cumulative inflation under transitional', () => {
        const base = makeMacro({ monetaryStandard: 'transitional', cumulativeInflation: 0 });
        const inflated = makeMacro({ monetaryStandard: 'transitional', cumulativeInflation: 0.5 });
        expect(getPurchasingPowerMultiplier(inflated)).toBe(1.5);
    });

    it('decreases with BTC deflation over time', () => {
        const macro = makeMacro({
            monetaryStandard: 'bitcoin',
            btcDeflationRate: 0.1,
            yearsOnBtcStandard: 5
        });
        const mult = getPurchasingPowerMultiplier(macro);
        expect(mult).toBeCloseTo(Math.pow(0.9, 5), 10);
        expect(mult).toBeLessThan(1);
    });
});
