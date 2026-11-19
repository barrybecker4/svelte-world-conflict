import type { MacroState } from '#lib/game/types.js';
import { BTC_AVAILABLE_SUPPLY, EXTERNAL_BTC_HOLDING_FRACTION } from '#lib/game/constants/gameConstants.js';

export function getBtcPerDollarForDisplay(macro: MacroState | null | undefined): number {
    if (!macro || macro.monetaryStandard !== 'bitcoin') return 1;

    const atTransition = macro.btcPerDollarAtTransition ?? 0;
    if (atTransition > 0) return atTransition;

    const bitcoinPrice = macro.assetPrices?.bitcoin;
    if (bitcoinPrice != null && bitcoinPrice > 0 && Number.isFinite(bitcoinPrice)) {
        return 1 / bitcoinPrice;
    }
    return 1;
}

export function toNumeraireForDisplay(amountDollars: number, macro: MacroState | null | undefined): number {
    if (!macro || macro.monetaryStandard !== 'bitcoin') return amountDollars;
    const bitcoinPerDollar = getBtcPerDollarForDisplay(macro);
    return amountDollars * bitcoinPerDollar;
}

export function toNumeraireForDisplayCost(amountDollars: number, macro: MacroState | null | undefined): number {
    if (!macro || macro.monetaryStandard !== 'bitcoin') return amountDollars;

    const bitcoinPerDollar = getBtcPerDollarForDisplay(macro);
    const deflation = Math.pow(1 - (macro.btcDeflationRate ?? 0), macro.yearsOnBtcStandard ?? 0);
    return amountDollars * bitcoinPerDollar * deflation;
}

export function getDisplayCapSupply(macro: MacroState | null | undefined): number {
    const supply = macro?.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    if (supply <= 0) return BTC_AVAILABLE_SUPPLY;
    if (macro?.monetaryStandard !== 'bitcoin') return supply;
    return supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
}

/** Absolute BTC tolerance (fractions of a coin). */
const DISPLAY_CAP_EPSILON_BTC = 1e-8;
/** Relative tolerance so values at the allocable-supply ceiling (e.g. clamped globalGdpBtc) do not trip "exceeds supply" from float noise. */
const DISPLAY_CAP_RELATIVE_EPSILON = 1e-12;

/**
 * True when `amount` is meaningfully above `cap` for UI warnings. Values within a small absolute/relative band of `cap` are treated as at-cap.
 */
export function btcAmountExceedsDisplayCap(amount: number, cap: number): boolean {
    if (!Number.isFinite(amount)) return false;
    if (!Number.isFinite(cap) || cap <= 0) return amount > DISPLAY_CAP_EPSILON_BTC;
    const tolerance = Math.max(DISPLAY_CAP_EPSILON_BTC, cap * DISPLAY_CAP_RELATIVE_EPSILON);
    return amount > cap + tolerance;
}
