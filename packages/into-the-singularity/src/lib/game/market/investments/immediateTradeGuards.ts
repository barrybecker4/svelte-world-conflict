import type { MacroState } from '#lib/game/types.js';
import type { TradableAsset } from '#lib/game/types/events/index.js';
import { isTradableAsset, getAssetPrice } from '../assetKeys';
import type { ImmediateTradeResult, InvestmentTradeFailureReason } from './tradeTypes';
import { tradeFailureMessage } from './tradeTypes';

function fail(reason: InvestmentTradeFailureReason): ImmediateTradeResult {
    return { success: false, error: tradeFailureMessage(reason), reason };
}

export function guardImmediateTradableAssetTrade(
    side: 'buy' | 'sell',
    asset: string,
    amount: number,
    macro: MacroState
): ImmediateTradeResult | null {
    if (!isTradableAsset(asset)) return fail('invalid_asset');
    if (typeof amount !== 'number' || amount <= 0) {
        return fail('invalid_amount');
    }
    if (side === 'buy' && asset === 'bitcoin' && macro.monetaryStandard === 'bitcoin') {
        return fail('bitcoin_standard_buy_blocked');
    }
    if (side === 'sell' && asset === 'bitcoin' && macro.monetaryStandard === 'bitcoin') {
        return fail('bitcoin_standard_sell_blocked');
    }
    if (asset === 'bond_index' && macro.monetaryStandard === 'bitcoin') {
        return fail('bonds_bitcoin_standard_blocked');
    }
    if (!macro.assetPrices || getAssetPrice(asset as TradableAsset, macro) <= 0) {
        return fail('asset_price_unavailable');
    }
    return null;
}
