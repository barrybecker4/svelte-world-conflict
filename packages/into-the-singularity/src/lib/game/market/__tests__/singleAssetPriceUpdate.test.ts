import { describe, it, expect } from 'vitest';
import type { MacroState } from '#lib/game/types.js';
import { applyBitcoinExpectedReturnFloor } from '../updater/singleAssetPriceUpdate';

function makeMacro(overrides: Partial<MacroState> = {}): MacroState {
    return {
        monetaryStandard: 'fiat',
        inflationRate: 0.1,
        cumulativeInflation: 0.2,
        bitcoinAdoption: 60,
        fearIndex: 40,
        marketSentiment: 0.55,
        fiatConfidence: 55,
        ...overrides
    } as MacroState;
}

describe('applyBitcoinExpectedReturnFloor', () => {
    it('leaves expected return unchanged under bitcoin standard', () => {
        const macro = makeMacro({ monetaryStandard: 'bitcoin' });
        expect(applyBitcoinExpectedReturnFloor(0.05, macro)).toBe(0.05);
    });

    it('when inflation is high, lifts low expected return to inflation-scaled floor', () => {
        const macro = makeMacro({ inflationRate: 0.1 });
        const low = 0.02;
        const floored = applyBitcoinExpectedReturnFloor(low, macro);
        expect(floored).toBeGreaterThan(low);
        expect(floored).toBeGreaterThanOrEqual(macro.inflationRate * 1.2);
    });

    it('under fiat adds inflation and hedge terms on top of the passed-in expected return', () => {
        const macro = makeMacro({ inflationRate: 0.1 });
        const base = 0.5;
        const adjusted = applyBitcoinExpectedReturnFloor(base, macro);
        expect(adjusted).toBeGreaterThan(base);
    });
});
