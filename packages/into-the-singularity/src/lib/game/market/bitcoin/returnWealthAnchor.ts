import type { MacroState } from '#lib/game/types.js';
import { BTC_AVAILABLE_SUPPLY } from '#lib/game/constants/gameConstants.js';
import {
    RETURN_DEFAULT_GLOBAL_GDP,
    RETURN_WEALTH_TO_GDP_MULTIPLIER,
    RETURN_WEALTH_ANCHOR_MIN_ADOPTION,
    RETURN_WEALTH_ANCHOR_CLAMP_NEG,
    RETURN_WEALTH_ANCHOR_CLAMP_POS,
    WEALTH_SHARE_ANCHOR_STRENGTH,
    WEALTH_SHARE_ANCHOR_SIM_DAY_RAMP
} from './constants';

function wealthShareEarlyGameWarmup(simulationDaysElapsed?: number): number {
    if (simulationDaysElapsed === undefined) return 1;
    const d = Math.max(0, simulationDaysElapsed);
    return Math.min(1, d / WEALTH_SHARE_ANCHOR_SIM_DAY_RAMP);
}

export function computeWealthShareAnchor(
    macro: MacroState,
    currentPrice: number,
    adoptionFactor: number,
    simulationDaysElapsed?: number
): number {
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
    const clamped = Math.max(
        RETURN_WEALTH_ANCHOR_CLAMP_NEG,
        Math.min(RETURN_WEALTH_ANCHOR_CLAMP_POS, WEALTH_SHARE_ANCHOR_STRENGTH * deviation)
    );
    return clamped * wealthShareEarlyGameWarmup(simulationDaysElapsed);
}
