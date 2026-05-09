import type { GameState } from '$lib/game/types';
import type { TradableAsset } from '$lib/game/types/events';
import {
    BTC_AVAILABLE_SUPPLY,
    BTC_PORTFOLIO_NOTIONAL_CAP_SUPPLY_MULT,
    EXTERNAL_BTC_HOLDING_FRACTION
} from '$lib/game/constants/gameConstants';
import { getCompanyByFounderId } from '$lib/game/utils/companyUtils';
import { getAssetPrice } from '$lib/game/market/assetKeys';
import { calculatePortfolioValue } from '$lib/game/market/investments';

const PORTFOLIO_MARK_TO_MARKET_ASSETS: TradableAsset[] = ['stock_index', 'bond_index', 'gold', 'real_estate'];

export function getAllocableSupply(state: GameState): number {
    const supply = state.macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    return supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
}

/**
 * If mark-to-market portfolio value (tradable indices + stakes in other firms) exceeds a generous
 * multiple of BTC supply, scale holdings down. Prevents net worth from exceeding all coins in existence
 * when past bugs or pathological prices created absurd `quantity = spend / price` fills.
 */
export function clampBitcoinStandardPortfolioNotional(state: GameState): void {
    if (state.macro.monetaryStandard !== 'bitcoin') return;
    const supply = state.macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    if (!Number.isFinite(supply) || supply <= 0) return;
    const cap = supply * BTC_PORTFOLIO_NOTIONAL_CAP_SUPPLY_MULT;
    const macro = state.macro;
    const companies = state.companies;

    for (const company of companies.values()) {
        if (company.status !== 'active' || !company.portfolio) continue;
        const p = company.portfolio;
        let tradable = 0;
        for (const a of PORTFOLIO_MARK_TO_MARKET_ASSETS) {
            tradable += (p[a] ?? 0) * getAssetPrice(a, macro);
        }
        let playerCompanies = 0;
        for (const [founderId, shares] of p.player_companies) {
            const target = getCompanyByFounderId(companies, founderId);
            if (target && target.status === 'active') {
                playerCompanies += shares * target.sharePrice;
            }
        }
        const grand = tradable + playerCompanies;
        if (grand <= cap || grand <= 0) continue;
        const scale = cap / grand;
        for (const a of PORTFOLIO_MARK_TO_MARKET_ASSETS) {
            p[a] *= scale;
        }
        for (const founderId of [...p.player_companies.keys()]) {
            const sh = p.player_companies.get(founderId) ?? 0;
            p.player_companies.set(founderId, sh * scale);
        }
        const portfolioValue = calculatePortfolioValue(p, macro, companies);
        company.netWorth = company.cash + company.valuation + portfolioValue - (company.totalDebt ?? 0);
    }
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
    const supply = state.macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    for (const company of state.companies.values()) {
        let changed = false;
        if (Number.isFinite(supply) && supply > 0 && (company.valuation ?? 0) > supply) {
            company.valuation = supply;
            const shares = company.sharesOutstanding ?? 1;
            if (shares > 0) company.sharePrice = company.valuation / shares;
            changed = true;
        }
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
