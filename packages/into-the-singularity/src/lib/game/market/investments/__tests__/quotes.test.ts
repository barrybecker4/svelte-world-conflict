import { describe, it, expect } from 'vitest';
import type { MacroState } from '#lib/game/types.js';
import { resolveTradableQuote } from '../quotes';

describe('resolveTradableQuote', () => {
    it('raises tiny stored index prices to the Bitcoin transition-aware floor', () => {
        const macro = {
            monetaryStandard: 'bitcoin',
            assetPrices: {
                stockIndex: 1e-8,
                bondIndex: 100,
                gold: 2000,
                bitcoin: 80_000,
                realEstate: 300_000
            },
            assetPricesAtBtcTransition: {
                stockIndex: 0.001,
                bondIndex: 0.0002,
                gold: 0.005,
                realEstate: 0.01
            }
        } as unknown as MacroState;
        const q = resolveTradableQuote('stock_index', macro, new Map());
        expect('error' in q).toBe(false);
        if ('price' in q) {
            expect(q.price).toBeGreaterThanOrEqual(1e-10);
            expect(q.price).toBeGreaterThanOrEqual(0.001 * 1e-4);
        }
    });
});
