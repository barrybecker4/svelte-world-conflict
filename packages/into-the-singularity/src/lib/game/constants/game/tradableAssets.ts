/** Index assets traded on the macro market (not player_company stakes). */
export const TRADABLE_INDEX_ASSETS = ['stock_index', 'bond_index', 'gold', 'bitcoin', 'real_estate'] as const;

export type TradableIndexAsset = (typeof TRADABLE_INDEX_ASSETS)[number];

export function isTradableIndexAsset(s: string): s is TradableIndexAsset {
    return (TRADABLE_INDEX_ASSETS as readonly string[]).includes(s);
}
