import { describe, it, expect } from 'vitest';
import { guardImmediateTradableAssetTrade } from '../investments/immediateTradeGuards';
import type { MacroState } from '#lib/game/types.js';
import { BTC_AVAILABLE_SUPPLY } from '#lib/game/constants/gameConstants.js';

function makeMacro(overrides: Partial<MacroState> = {}): MacroState {
    return {
        btcCirculatingSupply: BTC_AVAILABLE_SUPPLY,
        monetaryStandard: 'fiat',
        assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50_000, realEstate: 300_000 },
        ...overrides
    } as MacroState;
}

describe('immediateTradeGuards', () => {
    it('returns null when tradable buy is allowed', () => {
        const macro = makeMacro();
        expect(guardImmediateTradableAssetTrade('buy', 'bitcoin', 1000, macro)).toBeNull();
    });

    it('returns failure for invalid asset string', () => {
        const macro = makeMacro();
        const r = guardImmediateTradableAssetTrade('buy', 'not_an_asset', 100, macro);
        expect(r?.success).toBe(false);
        expect(r?.reason).toBe('invalid_asset');
    });

    it('returns failure for non-positive amount', () => {
        const macro = makeMacro();
        const r = guardImmediateTradableAssetTrade('buy', 'gold', -1, macro);
        expect(r?.reason).toBe('invalid_amount');
    });

    it('blocks bond trades under bitcoin standard', () => {
        const macro = makeMacro({ monetaryStandard: 'bitcoin' });
        const r = guardImmediateTradableAssetTrade('buy', 'bond_index', 1000, macro);
        expect(r?.reason).toBe('bonds_bitcoin_standard_blocked');
    });
});
