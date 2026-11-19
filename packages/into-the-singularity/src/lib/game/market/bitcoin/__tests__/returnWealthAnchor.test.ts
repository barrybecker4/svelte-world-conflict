import { describe, it, expect } from 'vitest';
import type { MacroState } from '#lib/game/types.js';
import { BTC_AVAILABLE_SUPPLY } from '#lib/game/constants/gameConstants.js';
import { RETURN_WEALTH_ANCHOR_MIN_ADOPTION } from '../constants';
import { computeWealthShareAnchor } from '../returnWealthAnchor';

function m(overrides: Partial<MacroState> = {}): MacroState {
    return {
        btcCirculatingSupply: BTC_AVAILABLE_SUPPLY,
        globalGdp: 100_000_000_000_000,
        assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50_000, realEstate: 300_000 },
        monetaryStandard: 'fiat',
        ...overrides
    } as MacroState;
}

describe('computeWealthShareAnchor', () => {
    it('returns 0 when adoption factor is at or below minimum', () => {
        expect(computeWealthShareAnchor(m(), 50_000, RETURN_WEALTH_ANCHOR_MIN_ADOPTION)).toBe(0);
        expect(computeWealthShareAnchor(m(), 50_000, 0)).toBe(0);
    });

    it('returns 0 when supply is not positive', () => {
        expect(computeWealthShareAnchor(m({ btcCirculatingSupply: 0 }), 50_000, 0.1)).toBe(0);
    });

    it('scales downward early in simulated calendar when simulation day count is supplied', () => {
        expect(computeWealthShareAnchor(m(), 50_000, 0.1, 0)).toBe(0);
        expect(computeWealthShareAnchor(m(), 50_000, 0.1, 252)).not.toBe(0);
    });

    it('uses globalGdpBtc path under bitcoin standard when set', () => {
        const btcPrice = 60_000;
        const globalGdpBtc = 1_000_000;
        const macro = m({
            monetaryStandard: 'bitcoin',
            globalGdpBtc,
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: btcPrice, realEstate: 300_000 }
        });
        const adoption = 0.05;
        const anchor = computeWealthShareAnchor(macro, 50_000, adoption);
        expect(Number.isFinite(anchor)).toBe(true);
        expect(anchor).not.toBe(0);
    });
});
