import type { GameState } from '$lib/game/types';
import { BTC_AVAILABLE_SUPPLY, EXTERNAL_BTC_HOLDING_FRACTION } from '$lib/game/constants/gameConstants';

export function getAllocableSupply(state: GameState): number {
    const supply = state.macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    return supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
}

export function ensureBitcoinStandardPortfolioSanity(state: GameState): void {
    if (state.macro.monetaryStandard !== 'bitcoin') return;
    for (const company of state.companies.values()) {
        if (company.status !== 'active') continue;
        if (company.portfolio && typeof company.portfolio === 'object' && (company.portfolio.bitcoin ?? 0) !== 0) {
            company.portfolio.bitcoin = 0;
        }
    }
}

export function ensureBitcoinStandardFinancialSanity(state: GameState): void {
    if (state.macro.monetaryStandard !== 'bitcoin') return;
    const cap = getAllocableSupply(state);
    for (const company of state.companies.values()) {
        if (company.status !== 'active') continue;
        if (company.cash > cap) company.cash = cap;
        if ((company.creditLine ?? 0) > cap) company.creditLine = cap;
        if ((company.creditUsed ?? 0) > cap) company.creditUsed = cap;
        if ((company.totalDebt ?? 0) > cap) company.totalDebt = cap;
    }
}
