import type { MacroState } from '#lib/game/types.js';
import type { TradableAsset } from '#lib/game/types/events/index.js';
import { getAssetPriceKey, minTradableAssetQuoteBtc } from '../assetKeys';
import { ASSET_CONFIGS } from '../config';
import { BTC_FLOW_PREMIUM_DECAY_DAILY } from '#lib/game/constants/gameConstants.js';
import { getEffectiveDailyVolatility } from './dailyVolatility';
import {
    blendBitcoinSpotAgainstNew,
    bondDurationMultiplier,
    computePreShockDailyReturn
} from './singleAssetDailyReturn';
import { computeNewPrice, computeRandomShockForAsset, type SingleAssetContext } from './priceComputation';

const MIN_ASSET_PRICE_FIAT = 0.01;

export { applyBitcoinExpectedReturnFloor } from './singleAssetDailyReturn';

function resolveMinAssetPrice(macro: MacroState, asset: TradableAsset): number {
    if (macro.monetaryStandard === 'bitcoin' && asset !== 'bitcoin') {
        return minTradableAssetQuoteBtc(macro, asset);
    }
    return MIN_ASSET_PRICE_FIAT;
}

function writeUpdatedAssetPrice(
    macro: MacroState,
    asset: TradableAsset,
    priceKey: keyof MacroState['assetPrices'],
    currentPrice: number,
    newPrice: number
): void {
    if (asset === 'bitcoin') {
        macro.assetPrices[priceKey] = blendBitcoinSpotAgainstNew(macro, currentPrice, newPrice, MIN_ASSET_PRICE_FIAT);
        macro.btcFlowPremiumAnnual = (macro.btcFlowPremiumAnnual ?? 0) * BTC_FLOW_PREMIUM_DECAY_DAILY;
        return;
    }
    if (macro.monetaryStandard === 'bitcoin') {
        macro.assetPrices[priceKey] = Math.max(minTradableAssetQuoteBtc(macro, asset), newPrice);
    } else {
        macro.assetPrices[priceKey] = newPrice;
    }
}

export function updateSingleAssetPrice(
    asset: TradableAsset,
    macro: MacroState,
    now: Date,
    ctx: SingleAssetContext
): void {
    if (asset === 'bitcoin' && macro.monetaryStandard === 'bitcoin') return;
    const config = ASSET_CONFIGS[asset];
    const priceKey = getAssetPriceKey(asset);
    const currentPrice = macro.assetPrices[priceKey] || 0;
    // Stale zero prices are not revived here; other systems must reset positive prices first.
    if (currentPrice <= 0) return;

    const { dailyReturn, burstMultiplier } = computePreShockDailyReturn(asset, macro, currentPrice, now, ctx);
    const bondPriceMultiplier = bondDurationMultiplier(asset, ctx);
    const dailyVolatility = getEffectiveDailyVolatility(
        asset,
        config,
        macro,
        asset === 'bitcoin' ? currentPrice : undefined
    );
    const randomShock = computeRandomShockForAsset(
        asset,
        macro,
        dailyVolatility,
        ctx,
        asset === 'bitcoin' ? currentPrice : undefined
    );
    const newPrice = computeNewPrice(
        currentPrice,
        dailyReturn,
        randomShock,
        burstMultiplier,
        bondPriceMultiplier,
        asset,
        resolveMinAssetPrice(macro, asset)
    );
    writeUpdatedAssetPrice(macro, asset, priceKey, currentPrice, newPrice);
}
