// Shared asset key mapping and helpers

import type { MacroState } from '#lib/game/types.js';
import type { TradableAsset } from '#lib/game/types/events/index.js';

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

/** Absolute floor used when no Bitcoin transition snapshot exists. */
const MIN_ABSOLUTE_BTC_TRADABLE_QUOTE = 1e-8;
/** Never let tradable quotes fall below this fraction of the post-transition price; prevents spend/price buys from minting absurd share counts when the global 1e-8 floor is far below real index prices. */
const MIN_QUOTE_RELATIVE_TO_BTC_TRANSITION = 1e-4;

/**
 * Minimum BTC price per unit for tradable index assets under the Bitcoin standard.
 * Buys use `quantity = cashBtc / price`; a quote at the raw 1e-8 floor while transition prices are ~1e-3 BTC
 * inflates holdings by orders of magnitude and makes net worth (mark-to-market) exceed all BTC in existence.
 */
export function minTradableAssetQuoteBtc(macro: MacroState, asset: TradableAsset): number {
    if (macro.monetaryStandard !== 'bitcoin' || asset === 'bitcoin') {
        return MIN_ABSOLUTE_BTC_TRADABLE_QUOTE;
    }
    const key = ASSET_PRICE_KEYS[asset];
    const at = macro.assetPricesAtBtcTransition?.[key];
    if (typeof at !== 'number' || at <= 0 || !Number.isFinite(at)) {
        return MIN_ABSOLUTE_BTC_TRADABLE_QUOTE;
    }
    return Math.max(MIN_ABSOLUTE_BTC_TRADABLE_QUOTE, at * MIN_QUOTE_RELATIVE_TO_BTC_TRANSITION);
}
