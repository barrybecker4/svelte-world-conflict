import { describe, it, expect } from 'vitest';
import { computeBtcMeanReversion } from '../returnMeanReversion';
import { BTC_AVAILABLE_SUPPLY } from '#lib/game/constants/gameConstants.js';
import type { MacroState } from '#lib/game/types.js';

function macroNoUtilDampening(): MacroState {
    return {
        monetaryStandard: 'fiat',
        btcCirculatingSupply: BTC_AVAILABLE_SUPPLY,
        companyBtcHoldings: 0,
        assetPrices: { bitcoin: 100_000 }
    } as MacroState;
}

describe('computeBtcMeanReversion', () => {
    it('returns 0 at or below ratio threshold', () => {
        const m = macroNoUtilDampening();
        expect(computeBtcMeanReversion(m, 5)).toBe(0);
        expect(computeBtcMeanReversion(m, 6)).toBe(0);
    });

    it('uses linear slope for moderate excess above threshold', () => {
        const m = macroNoUtilDampening();
        const r7 = computeBtcMeanReversion(m, 7);
        const r8 = computeBtcMeanReversion(m, 8);
        expect(r7).toBeCloseTo(-0.035, 6);
        expect(r8).toBeCloseTo(-0.07, 6);
        expect(r8 - r7).toBeCloseTo(-0.035, 6);
    });

    it('applies steep slope after linear excess range', () => {
        const m = macroNoUtilDampening();
        const r14 = computeBtcMeanReversion(m, 14);
        const r15 = computeBtcMeanReversion(m, 15);
        expect(r14).toBeCloseTo(-0.035 * 8, 5);
        expect(r15 - r14).toBeCloseTo(-0.065, 5);
    });

    it('hits cap at very high ratio', () => {
        const m = macroNoUtilDampening();
        expect(computeBtcMeanReversion(m, 100)).toBe(-0.36);
        expect(computeBtcMeanReversion(m, 50)).toBe(-0.36);
    });

    it('adds below-baseline pull under fiat when ratio in (0, 1)', () => {
        const m = macroNoUtilDampening();
        const highOnly = computeBtcMeanReversion(m, 0.8);
        expect(highOnly).toBeGreaterThan(0);
        expect(highOnly).toBeLessThanOrEqual(0.27);
    });
});
