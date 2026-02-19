// Shared asset key mapping and helpers

import type { MacroState } from '$lib/game/types';
import type { TradableAsset } from '$lib/game/types/events';

export const TRADABLE_ASSETS: TradableAsset[] = ['stock_index', 'bond_index', 'gold', 'bitcoin', 'real_estate'];

export function isTradableAsset(asset: string): asset is TradableAsset {
    return (TRADABLE_ASSETS as string[]).includes(asset);
}

const ASSET_PRICE_KEYS: Record<TradableAsset, keyof MacroState['assetPrices']> = {
    stock_index: 'stockIndex',
    bond_index: 'bondIndex',
    gold: 'gold',
    bitcoin: 'bitcoin',
    real_estate: 'realEstate'
};

export function getAssetPriceKey(asset: TradableAsset): keyof MacroState['assetPrices'] {
    return ASSET_PRICE_KEYS[asset];
}

export function getAssetPrice(asset: TradableAsset, macro: MacroState): number {
    return macro.assetPrices[ASSET_PRICE_KEYS[asset]] ?? 0;
}
