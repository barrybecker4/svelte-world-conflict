// Allocable BTC for in-game companies (excludes external-held fraction).
// Countable holdings and btcSupplyScarcityDenom sync in `refreshBitcoinSupplyLedgerInMacro` via macroEconomy game loop.

import type { MacroState } from '#lib/game/types.js';
import { EXTERNAL_BTC_HOLDING_FRACTION, BTC_AVAILABLE_SUPPLY } from '#lib/game/constants/gameConstants.js';

export function getMaxGameBtcHoldings(macro: MacroState): number {
    const supply = macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    return supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
}

export function getCompanyBtcUtilization(macro: MacroState): number {
    const maxGameHoldings = getMaxGameBtcHoldings(macro);
    const denom =
        macro.btcSupplyScarcityDenom !== undefined && macro.btcSupplyScarcityDenom !== null
            ? macro.btcSupplyScarcityDenom
            : maxGameHoldings;
    return denom > 0 ? (macro.companyBtcHoldings ?? 0) / denom : 0;
}
