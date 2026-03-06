import type { MacroState } from '$lib/game/types';

export const DEFAULT_GAME_START_YEAR = 2024;

export function getSimulatedGameYear(
    macro: MacroState,
    startingYear = DEFAULT_GAME_START_YEAR
): number {
    return startingYear + (macro.yearsElapsed ?? 0);
}

export function resolveBtcPerDollar(macro: MacroState): number {
    const transitionRate = macro.btcPerDollarAtTransition ?? 0;
    if (transitionRate > 0) {
        return transitionRate;
    }

    const bitcoinPrice = macro.assetPrices?.bitcoin ?? 0;
    if (bitcoinPrice > 0) {
        return 1 / bitcoinPrice;
    }

    return 1;
}

export function getBitcoinDeflationMultiplier(macro: MacroState): number {
    return Math.pow(1 - (macro.btcDeflationRate ?? 0), macro.yearsOnBtcStandard ?? 0);
}

export function applyBitcoinStandardAmount(amountInDollars: number, macro: MacroState): number {
    return amountInDollars * resolveBtcPerDollar(macro) * getBitcoinDeflationMultiplier(macro);
}

export function applyMonetaryStandardToDollarAmount(
    amountInDollars: number,
    macro: MacroState
): number {
    if (macro.monetaryStandard === 'bitcoin') {
        return applyBitcoinStandardAmount(amountInDollars, macro);
    }

    return amountInDollars * (1 + macro.cumulativeInflation);
}
