// Display names for tradable assets (keeps UI/recurring helpers off MarketUpdater)

import type { TradableAsset } from '#lib/game/types/events/index.js';
import { ASSET_CONFIGS } from './config';

export function getAssetName(asset: TradableAsset): string {
    return ASSET_CONFIGS[asset].name;
}
