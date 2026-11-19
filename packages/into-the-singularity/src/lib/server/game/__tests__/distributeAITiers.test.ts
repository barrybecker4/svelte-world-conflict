import { describe, expect, it } from 'vitest';
import type { GameState } from '#lib/game/types.js';
import { distributeAITiers } from '../workforce/distributeAITiers';

function macro(standard: 'fiat' | 'bitcoin' = 'fiat'): GameState['macro'] {
    return {
        monetaryStandard: standard,
        assetPrices: { bitcoin: 1, stockIndex: 1, bondIndex: 1, gold: 1, realEstate: 1 }
    } as GameState['macro'];
}

describe('distributeAITiers', () => {
    it('returns zeros before assistants unlock year', () => {
        const r = distributeAITiers(100, 2023, 1e12, macro());
        expect(r.assistants + r.workers + r.managers + r.executives).toBe(0);
    });

    it('assigns all equivalent to assistants when only assistants tier available', () => {
        const r = distributeAITiers(10, 2025, 1e12, macro());
        expect(r.assistants).toBeGreaterThan(0);
        expect(r.workers).toBe(0);
        expect(r.managers).toBe(0);
        expect(r.executives).toBe(0);
    });

    it('splits workers and assistants from 2027 with high cash', () => {
        const r = distributeAITiers(100, 2028, 1e15, macro());
        expect(r.workers).toBeGreaterThan(0);
        expect(r.assistants).toBeGreaterThan(0);
    });

    it('returns zeros when availableCash is zero', () => {
        const r = distributeAITiers(50, 2030, 0, macro());
        expect(r.assistants + r.workers + r.managers + r.executives).toBe(0);
    });

    it('includes managers and executives when year gates pass', () => {
        const r = distributeAITiers(200, 2040, 1e18, macro());
        expect(r.managers).toBeGreaterThan(0);
        expect(r.executives).toBeGreaterThan(0);
    });
});
