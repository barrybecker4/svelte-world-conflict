import type { MacroState } from '$lib/game/types';
import { BTC_AVAILABLE_SUPPLY } from '$lib/game/constants/gameConstants';
import {
    RETURN_DEFAULT_GLOBAL_GDP,
    RETURN_WEALTH_TO_GDP_MULTIPLIER,
    RETURN_WEALTH_ANCHOR_MIN_ADOPTION,
    RETURN_WEALTH_ANCHOR_CLAMP_NEG,
    RETURN_WEALTH_ANCHOR_CLAMP_POS,
    WEALTH_SHARE_ANCHOR_STRENGTH
} from './constants';

export function computeWealthShareAnchor(macro: MacroState, currentPrice: number, adoptionFactor: number): number {
    if (adoptionFactor <= RETURN_WEALTH_ANCHOR_MIN_ADOPTION) return 0;
    const supply = macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    if (supply <= 0) return 0;
    const btcPrice = macro.assetPrices?.bitcoin ?? 1;
    const globalWealth =
        macro.monetaryStandard === 'bitcoin' && macro.globalGdpBtc != null && btcPrice > 0
            ? macro.globalGdpBtc * btcPrice * RETURN_WEALTH_TO_GDP_MULTIPLIER
            : (macro.globalGdp ?? RETURN_DEFAULT_GLOBAL_GDP) * RETURN_WEALTH_TO_GDP_MULTIPLIER;
    const targetMarketCap = globalWealth * adoptionFactor;
    const targetPrice = targetMarketCap / supply;
    if (targetPrice <= 0) return 0;
    const deviation = (targetPrice - currentPrice) / targetPrice;
    return Math.max(
        RETURN_WEALTH_ANCHOR_CLAMP_NEG,
        Math.min(RETURN_WEALTH_ANCHOR_CLAMP_POS, WEALTH_SHARE_ANCHOR_STRENGTH * deviation)
    );
}
