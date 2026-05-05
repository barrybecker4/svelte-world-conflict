import type { GameState } from '$lib/game/types';
import { BTC_AVAILABLE_SUPPLY, EXTERNAL_BTC_HOLDING_FRACTION } from '$lib/game/constants/gameConstants';
import { calculatePortfolioValue } from '$lib/game/market/investments';

export function getAllocableSupply(state: GameState): number {
    const supply = state.macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    return supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
}

export function ensureBitcoinStandardPortfolioSanity(state: GameState): void {
    if (state.macro.monetaryStandard !== 'bitcoin') return;
    for (const company of state.companies.values()) {
        if (company.status !== 'active') continue;
        if (company.portfolio && typeof company.portfolio === 'object') {
            const residualBitcoin = company.portfolio.bitcoin ?? 0;
            if (residualBitcoin > 0) {
                company.cash += residualBitcoin;
            }
            if (residualBitcoin !== 0) {
                company.portfolio.bitcoin = 0;
            }
        }
        if ((company.portfolioBtcExcludedFromInGameSupply ?? 0) > 0) {
            company.portfolioBtcExcludedFromInGameSupply = 0;
        }
    }
}

export function ensureBitcoinStandardFinancialSanity(state: GameState): void {
    if (state.macro.monetaryStandard !== 'bitcoin') return;
    const cap = getAllocableSupply(state);
    for (const company of state.companies.values()) {
        let changed = false;
        if (company.cash > cap) {
            company.cash = cap;
            changed = true;
        }
        if ((company.creditLine ?? 0) > cap) {
            company.creditLine = cap;
            changed = true;
        }
        if ((company.creditUsed ?? 0) > cap) {
            company.creditUsed = cap;
            changed = true;
        }
        if ((company.totalDebt ?? 0) > cap) {
            company.totalDebt = cap;
            changed = true;
        }
        if (changed) {
            // Keep displayed financial summary in sync after cap enforcement.
            const portfolioValue = calculatePortfolioValue(company.portfolio, state.macro, state.companies);
            company.netWorth = company.cash + company.valuation + portfolioValue - (company.totalDebt ?? 0);
        }
    }
}
