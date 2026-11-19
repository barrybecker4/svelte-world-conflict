import type { GameState } from '#lib/game/types.js';

/**
 * Scale a nominal (pre-Bitcoin-transition) dollar-denominated amount into game numeraire
 * when on the Bitcoin standard (BTC/USD at transition × deflation factor).
 */
export function applyBitcoinStandardToNominalAmount(macro: GameState['macro'], nominalAmount: number): number {
    if (macro.monetaryStandard !== 'bitcoin') return nominalAmount;
    const btcPerDollar =
        (macro.btcPerDollarAtTransition ?? 0) > 0
            ? macro.btcPerDollarAtTransition!
            : macro.assetPrices?.bitcoin && macro.assetPrices.bitcoin > 0
              ? 1 / macro.assetPrices.bitcoin
              : 1;
    return nominalAmount * btcPerDollar * Math.pow(1 - (macro.btcDeflationRate ?? 0), macro.yearsOnBtcStandard ?? 0);
}
