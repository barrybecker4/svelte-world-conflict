import { describe, it, expect } from 'vitest';
import type { MacroState } from '#lib/game/types.js';
import { minTradableAssetQuoteBtc } from '../assetKeys';

describe('minTradableAssetQuoteBtc', () => {
    it('uses transition snapshot so index floors stay near real BTC prices', () => {
        const macro = {
            monetaryStandard: 'bitcoin',
            assetPricesAtBtcTransition: {
                stockIndex: 0.002,
                bondIndex: 0.0005,
                gold: 0.01,
                realEstate: 0.02
            }
        } as unknown as MacroState;
        expect(minTradableAssetQuoteBtc(macro, 'stock_index')).toBeCloseTo(2e-7, 12);
        expect(minTradableAssetQuoteBtc(macro, 'bond_index')).toBeCloseTo(5e-8, 15);
    });

    it('falls back to absolute floor when no transition snapshot', () => {
        const macro = { monetaryStandard: 'bitcoin' } as unknown as MacroState;
        expect(minTradableAssetQuoteBtc(macro, 'stock_index')).toBe(1e-8);
    });
});
