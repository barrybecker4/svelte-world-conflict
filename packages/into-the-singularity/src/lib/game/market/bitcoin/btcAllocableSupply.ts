// Allocable BTC for in-game companies (excludes external-held fraction). companyBtcHoldings is synced in macroEconomy.

import type { MacroState } from '$lib/game/types';
import { EXTERNAL_BTC_HOLDING_FRACTION, BTC_AVAILABLE_SUPPLY } from '$lib/game/constants/gameConstants';

export function getMaxGameBtcHoldings(macro: MacroState): number {
    const supply = macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    return supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
}

export function getCompanyBtcUtilization(macro: MacroState): number {
    const maxGameHoldings = getMaxGameBtcHoldings(macro);
    return maxGameHoldings > 0 ? (macro.companyBtcHoldings ?? 0) / maxGameHoldings : 0;
}
