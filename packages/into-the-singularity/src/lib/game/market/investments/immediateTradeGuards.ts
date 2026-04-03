import type { MacroState } from '$lib/game/types';
import type { TradableAsset } from '$lib/game/types/events';
import { isTradableAsset, getAssetPrice } from '../assetKeys';
import type { ImmediateTradeResult } from './tradeTypes';

export function guardImmediateTradableAssetTrade(
    side: 'buy' | 'sell',
    asset: string,
    amount: number,
    macro: MacroState
): ImmediateTradeResult | null {
    if (!isTradableAsset(asset)) return { success: false, error: 'Invalid asset', reason: 'invalid_asset' };
    if (typeof amount !== 'number' || amount <= 0) {
        return { success: false, error: 'Invalid amount', reason: 'invalid_amount' };
    }
    if (side === 'buy' && asset === 'bitcoin' && macro.monetaryStandard === 'bitcoin') {
        return {
            success: false,
            error: 'Cannot buy bitcoin under bitcoin standard',
            reason: 'bitcoin_standard_buy_blocked'
        };
    }
    if (side === 'sell' && asset === 'bitcoin' && macro.monetaryStandard === 'bitcoin') {
        return {
            success: false,
            error: 'Cannot sell bitcoin under bitcoin standard',
            reason: 'bitcoin_standard_sell_blocked'
        };
    }
    if (asset === 'bond_index' && macro.monetaryStandard === 'bitcoin') {
        return {
            success: false,
            error: 'Bonds are not tradable under Bitcoin standard',
            reason: 'bonds_bitcoin_standard_blocked'
        };
    }
    if (!macro.assetPrices || getAssetPrice(asset as TradableAsset, macro) <= 0) {
        return { success: false, error: 'Asset price not available', reason: 'asset_price_unavailable' };
    }
    return null;
}
