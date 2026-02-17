// Investment order processing and portfolio management

import type { Company, MacroState, InvestmentOrder, Portfolio } from './types';
import type { TradableAsset } from './types/events';
import { getCompanyByFounderId } from './utils/companyUtils';
import {
    EXTERNAL_BTC_HOLDING_FRACTION,
    BTC_AVAILABLE_SUPPLY,
    BTC_SUPPLY_SHOCK_PRICE_MULTIPLIER,
    LARGE_BTC_TRADE_THRESHOLD,
    BTC_LARGE_TRADE_IMPACT_PER_10K,
    BTC_MAX_TRADE_IMPACT,
} from './constants/gameConstants';

const TRADABLE_ASSET_STRINGS: TradableAsset[] = [
    'stock_index',
    'bond_index',
    'gold',
    'bitcoin',
    'real_estate',
];

function isTradableAsset(asset: string): asset is TradableAsset {
    return TRADABLE_ASSET_STRINGS.includes(asset as TradableAsset);
}

const ASSET_PRICE_KEYS: Record<TradableAsset, string> = {
    stock_index: 'stockIndex',
    bond_index: 'bondIndex',
    gold: 'gold',
    bitcoin: 'bitcoin',
    real_estate: 'realEstate',
};

function getAssetPrice(asset: TradableAsset, macro: MacroState): number {
    return macro.assetPrices[ASSET_PRICE_KEYS[asset]] ?? 0;
}

/**
 * Total BTC held by all companies. Used for supply cap enforcement.
 */
function getTotalBitcoinHeld(companies: Map<string, Company>): number {
    let total = 0;
    for (const c of companies.values()) {
        total += c.portfolio?.bitcoin ?? 0;
    }
    return total;
}

/**
 * Available BTC for game companies to buy (supply minus external holdings minus current game holdings).
 */
function getAvailableBitcoinSupply(macro: MacroState, companies: Map<string, Company>): number {
    const supply = macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
    const totalHeld = getTotalBitcoinHeld(companies);
    return Math.max(0, maxGameHoldings - totalHeld);
}

/**
 * Create empty portfolio
 */
export function createEmptyPortfolio(): Portfolio {
    return {
        stock_index: 0,
        bond_index: 0,
        gold: 0,
        bitcoin: 0,
        real_estate: 0,
        player_companies: new Map(),
    };
}

/**
 * Calculate total portfolio value
 */
export function calculatePortfolioValue(portfolio: Portfolio, macro: MacroState, companies: Map<string, Company>): number {
    let total = 0;

    // Standard assets
    total += portfolio.stock_index * macro.assetPrices.stockIndex;
    total += portfolio.bond_index * macro.assetPrices.bondIndex;
    total += portfolio.gold * macro.assetPrices.gold;
    total += portfolio.bitcoin * macro.assetPrices.bitcoin;
    total += portfolio.real_estate * macro.assetPrices.realEstate;

    // Player company shares
    for (const [founderId, shares] of portfolio.player_companies) {
        const company = getCompanyByFounderId(companies, founderId);
        if (company) {
            total += shares * company.sharePrice;
        }
    }

    return total;
}

/**
 * Execute a single immediate market order for a tradable asset (no player_company).
 * Used by the Markets page Buy/Sell UI.
 */
export function executeImmediateAssetTrade(
    company: Company,
    side: 'buy' | 'sell',
    asset: string,
    amount: number,
    macro: MacroState,
    companies: Map<string, Company>
): { success: boolean; error?: string } {
    if (!isTradableAsset(asset)) {
        return { success: false, error: 'Invalid asset' };
    }
    if (typeof amount !== 'number' || amount <= 0) {
        return { success: false, error: 'Invalid amount' };
    }
    if (!company.portfolio || typeof company.portfolio !== 'object') {
        company.portfolio = createEmptyPortfolio();
    }
    const order: InvestmentOrder = { asset, type: 'market', side, amount };
    const result = executeMarketOrder(company, order, macro, companies);
    return result.success ? { success: true } : { success: false, error: result.error };
}

/**
 * Execute a market order immediately
 */
function executeMarketOrder(
    company: Company,
    order: InvestmentOrder,
    macro: MacroState,
    companies: Map<string, Company>
): { success: boolean; error?: string; executedPrice?: number; quantity?: number } {
    let price = 0;
    let quantity = 0;

    // Get current price
    if (typeof order.asset === 'string') {
        price = getAssetPrice(order.asset, macro);
        if (price <= 0) {
            return { success: false, error: `Invalid asset price for ${order.asset}` };
        }
    } else {
        // Player company
        const targetCompany = getCompanyByFounderId(companies, order.asset.playerId);
        if (!targetCompany) {
            return { success: false, error: 'Target company not found' };
        }
        price = targetCompany.sharePrice;
    }

    if (order.side === 'buy') {
        // Buy: amount is dollar amount
        quantity = order.amount / price;

        // Bitcoin supply cap: game companies compete for a fraction of circulating supply
        if (typeof order.asset === 'string' && order.asset === 'bitcoin') {
            const available = getAvailableBitcoinSupply(macro, companies);
            if (available <= 0) {
                price = price * BTC_SUPPLY_SHOCK_PRICE_MULTIPLIER;
                quantity = order.amount / price;
            } else {
                quantity = Math.min(quantity, available);
            }
        }

        if (company.cash < quantity * price) {
            return { success: false, error: 'Insufficient cash' };
        }

        const spendAmount = quantity * price;
        company.cash -= spendAmount;

        // Add to portfolio
        if (typeof order.asset === 'string') {
            (company.portfolio as Portfolio)[order.asset] += quantity;
        } else {
            const currentShares = (company.portfolio as Portfolio).player_companies.get(order.asset.playerId) || 0;
            (company.portfolio as Portfolio).player_companies.set(order.asset.playerId, currentShares + quantity);
        }
    } else {
        // Sell: amount is quantity
        quantity = order.amount;
        const saleValue = quantity * price;

        // Check if we have enough
        if (typeof order.asset === 'string') {
            if ((company.portfolio as Portfolio)[order.asset] < quantity) {
                return { success: false, error: `Insufficient ${order.asset} holdings` };
            }
            (company.portfolio as Portfolio)[order.asset] -= quantity;
        } else {
            const currentShares = (company.portfolio as Portfolio).player_companies.get(order.asset.playerId) || 0;
            if (currentShares < quantity) {
                return { success: false, error: 'Insufficient shares' };
            }
            (company.portfolio as Portfolio).player_companies.set(order.asset.playerId, currentShares - quantity);
        }

        company.cash += saleValue;
    }

    // Large Bitcoin trades move the price
    if (
        typeof order.asset === 'string' &&
        order.asset === 'bitcoin' &&
        quantity >= LARGE_BTC_TRADE_THRESHOLD
    ) {
        const impactPer10k = BTC_LARGE_TRADE_IMPACT_PER_10K;
        const rawImpact = (quantity / LARGE_BTC_TRADE_THRESHOLD) * impactPer10k;
        const clampedImpact = Math.min(rawImpact, BTC_MAX_TRADE_IMPACT);
        const currentBtcPrice = macro.assetPrices.bitcoin ?? 0;
        if (currentBtcPrice > 0) {
            if (order.side === 'buy') {
                macro.assetPrices.bitcoin = currentBtcPrice * (1 + clampedImpact);
            } else {
                macro.assetPrices.bitcoin = Math.max(0.01, currentBtcPrice * (1 - clampedImpact));
            }
        }
    }

    return { success: true, executedPrice: price, quantity };
}

/**
 * Check if a limit order should execute
 */
function shouldExecuteLimitOrder(
    order: InvestmentOrder,
    macro: MacroState,
    companies: Map<string, Company>
): boolean {
    let currentPrice = 0;

    if (typeof order.asset === 'string') {
        currentPrice = getAssetPrice(order.asset, macro);
    } else {
        const targetCompany = getCompanyByFounderId(companies, order.asset.playerId);
        if (!targetCompany) return false;
        currentPrice = targetCompany.sharePrice;
    }

    if (!order.limitPrice) return false;

    if (order.side === 'buy') {
        // Buy limit: execute when price <= limit
        return currentPrice <= order.limitPrice;
    } else {
        // Sell limit: execute when price >= limit
        return currentPrice >= order.limitPrice;
    }
}

/**
 * Process investment orders for a company
 * Called weekly when budget is applied
 */
export function processInvestmentOrders(
    company: Company,
    macro: MacroState,
    companies: Map<string, Company>
): void {
    // Initialize portfolio if needed
    if (!company.portfolio || typeof company.portfolio !== 'object') {
        company.portfolio = createEmptyPortfolio();
    }

    const portfolio = company.portfolio as Portfolio;
    const orders = company.weeklyBudget.investmentOrders;
    const executedOrders: InvestmentOrder[] = [];

    // Process market orders immediately
    for (const order of orders) {
        if (order.type === 'market') {
            const result = executeMarketOrder(company, order, macro, companies);
            if (result.success) {
                executedOrders.push(order);
            }
        }
    }

    // Check limit orders
    for (const order of orders) {
        if (order.type === 'limit' && shouldExecuteLimitOrder(order, macro, companies)) {
            const result = executeMarketOrder(company, order, macro, companies);
            if (result.success) {
                executedOrders.push(order);
            }
        }
    }

    // Remove executed orders
    company.weeklyBudget.investmentOrders = orders.filter(o => !executedOrders.includes(o));
}
