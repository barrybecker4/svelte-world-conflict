import type { Company, GameState } from '#lib/game/types.js';
import type { TradableAsset } from '#lib/game/types/events/index.js';
import {
    BTC_AVAILABLE_SUPPLY,
    BTC_NET_WORTH_MAX_SUPPLY_MULT,
    BTC_PORTFOLIO_NOTIONAL_CAP_SUPPLY_MULT,
    EXTERNAL_BTC_HOLDING_FRACTION
} from '#lib/game/constants/gameConstants.js';
import { getCompanyByFounderId } from '#lib/game/utils/companyUtils.js';
import { getAssetPrice } from '#lib/game/market/assetKeys.js';
import { calculatePortfolioValue } from '#lib/game/market/investments.js';

const PORTFOLIO_MARK_TO_MARKET_ASSETS: TradableAsset[] = ['stock_index', 'bond_index', 'gold', 'real_estate'];

export function getAllocableSupply(state: GameState): number {
    const supply = state.macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    return supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
}

export function getMaxBitcoinStandardNetWorth(state: GameState): number {
    const supply = state.macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    if (!Number.isFinite(supply) || supply <= 0) return 0;
    return supply * BTC_NET_WORTH_MAX_SUPPLY_MULT;
}

function refreshCompanyNetWorth(company: Company, state: GameState): number {
    const portfolioValue = calculatePortfolioValue(company.portfolio, state.macro, state.companies);
    const netWorth = company.cash + company.valuation + portfolioValue - (company.totalDebt ?? 0);
    company.netWorth = netWorth;
    return netWorth;
}

function scalePortfolioHoldings(company: Company, scale: number): void {
    const p = company.portfolio;
    if (!p || scale >= 1) return;
    for (const a of PORTFOLIO_MARK_TO_MARKET_ASSETS) {
        p[a] = (p[a] ?? 0) * scale;
    }
    for (const founderId of [...p.player_companies.keys()]) {
        const sh = p.player_companies.get(founderId) ?? 0;
        p.player_companies.set(founderId, sh * scale);
    }
}

function capCompanyNetWorthToMax(company: Company, state: GameState, maxNetWorth: number): void {
    if (company.status !== 'active') {
        refreshCompanyNetWorth(company, state);
        return;
    }
    let netWorth = refreshCompanyNetWorth(company, state);
    if (netWorth <= maxNetWorth) return;

    const debt = company.totalDebt ?? 0;
    let portfolioValue = calculatePortfolioValue(company.portfolio, state.macro, state.companies);
    const roomForPortfolio = maxNetWorth - company.cash - company.valuation + debt;
    if (portfolioValue > roomForPortfolio && portfolioValue > 0 && roomForPortfolio >= 0) {
        scalePortfolioHoldings(company, roomForPortfolio / portfolioValue);
        portfolioValue = calculatePortfolioValue(company.portfolio, state.macro, state.companies);
    }

    netWorth = company.cash + company.valuation + portfolioValue - debt;
    if (netWorth > maxNetWorth) {
        company.valuation = Math.max(0, maxNetWorth - company.cash - portfolioValue + debt);
        const shares = company.sharesOutstanding ?? 0;
        if (shares > 0) {
            company.sharePrice = company.valuation / shares;
        }
    }

    company.netWorth = Math.min(maxNetWorth, company.cash + company.valuation + portfolioValue - debt);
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
        scalePortfolioHoldings(company, scale);
        refreshCompanyNetWorth(company, state);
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
    const allocableCap = getAllocableSupply(state);
    const supply = state.macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    const maxNetWorth = getMaxBitcoinStandardNetWorth(state);

    for (const company of state.companies.values()) {
        if (Number.isFinite(supply) && supply > 0 && (company.valuation ?? 0) > supply) {
            company.valuation = supply;
        }
        if (company.cash > allocableCap) {
            company.cash = allocableCap;
        }
        if ((company.creditLine ?? 0) > allocableCap) {
            company.creditLine = allocableCap;
        }
        if ((company.creditUsed ?? 0) > allocableCap) {
            company.creditUsed = allocableCap;
        }
        if ((company.totalDebt ?? 0) > allocableCap) {
            company.totalDebt = allocableCap;
        }

        const shares = company.sharesOutstanding ?? 0;
        if (shares > 0 && Number.isFinite(company.valuation)) {
            company.sharePrice = company.valuation / shares;
            if (Number.isFinite(supply) && supply > 0 && company.sharePrice > supply) {
                company.sharePrice = supply;
            }
        }

        capCompanyNetWorthToMax(company, state, maxNetWorth);
    }
}

/** Pre/post macro and company ticks: clamp corrupt BTC-denominated balances and net worth. */
export function enforceBitcoinStandardSanity(state: GameState): void {
    ensureBitcoinStandardPortfolioSanity(state);
    clampBitcoinStandardPortfolioNotional(state);
    ensureBitcoinStandardFinancialSanity(state);
    clampBitcoinStandardPortfolioNotional(state);
}
