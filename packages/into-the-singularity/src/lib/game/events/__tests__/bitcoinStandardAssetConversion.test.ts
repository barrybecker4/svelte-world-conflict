import { describe, it, expect } from 'vitest';
import { convertAssetPricesToBitcoinAtTransition } from '$lib/game/events/processor/bitcoinStandard';
import type { MacroState } from '$lib/game/types';

describe('convertAssetPricesToBitcoinAtTransition', () => {
    it('throws when macro.assetPrices is missing', () => {
        const macro = {
            assetPrices: undefined
        } as unknown as MacroState;

        expect(() => convertAssetPricesToBitcoinAtTransition(macro, 50_000, 50_000)).toThrow(
            'Bitcoin standard transition requires macro.assetPrices'
        );
    });

    it('converts denominated asset prices when assetPrices exists', () => {
        const macro = {
            assetPrices: {
                stockIndex: 100,
                bondIndex: 100,
                gold: 2000,
                bitcoin: 50_000,
                realEstate: 400
            }
        } as unknown as MacroState;

        convertAssetPricesToBitcoinAtTransition(macro, 50_000, 50_000);

        const bitcoinPerDollar = 1 / 50_000;
        expect(macro.assetPrices!.stockIndex).toBeCloseTo(100 * bitcoinPerDollar);
        expect(macro.assetPrices!.bondIndex).toBeCloseTo(100 * bitcoinPerDollar);
        expect(macro.assetPrices!.bitcoin).toBe(50_000);
    });
});
