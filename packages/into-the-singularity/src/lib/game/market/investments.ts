// Investment order processing and portfolio management

import type { Company, MacroState, InvestmentOrder, Portfolio } from '$lib/game/types';
import type { TradableAsset } from '$lib/game/types/events';
import { getCompanyByFounderId } from '$lib/game/utils/companyUtils';
import { isTradableAsset, getAssetPrice } from './assetKeys';
import {
    EXTERNAL_BTC_HOLDING_FRACTION,
    BTC_AVAILABLE_SUPPLY,
    BTC_SCARCITY_BASE_MULTIPLIER,
    BTC_SCARCITY_EXPONENT,
    BTC_SCARCITY_CRITICAL_UTILIZATION,
    BTC_SCARCITY_CRITICAL_MULTIPLIER,
    LARGE_BTC_TRADE_THRESHOLD,
    BTC_TRADE_IMPACT_PER_THRESHOLD,
    BTC_MAX_TRADE_IMPACT,
    BTC_UTILIZATION_IMPACT_BOOST_THRESHOLD,
    BTC_UTILIZATION_IMPACT_BOOST_STRENGTH
} from '$lib/game/constants/gameConstants';

function getTotalBitcoinHeld(companies: Map<string, Company>): number {
    let total = 0;
    for (const c of companies.values()) {
        total += c.portfolio?.bitcoin ?? 0;
    }
    return total;
}

function getBtcSupplyInfo(
    macro: MacroState,
    companies: Map<string, Company>
): { available: number; maxGameHoldings: number; totalHeld: number } {
    const supply = macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
    const totalHeld = getTotalBitcoinHeld(companies);
    const available = Math.max(0, maxGameHoldings - totalHeld);
    return { available, maxGameHoldings, totalHeld };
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
        player_companies: new Map()
    };
}

/**
 * Calculate total portfolio value
 */
export function calculatePortfolioValue(
    portfolio: Portfolio,
    macro: MacroState,
    companies: Map<string, Company>
): number {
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
    if (!isTradableAsset(asset)) return { success: false, error: 'Invalid asset' };
    if (typeof amount !== 'number' || amount <= 0) return { success: false, error: 'Invalid amount' };
    if (!macro.assetPrices || getAssetPrice(asset as TradableAsset, macro) <= 0) {
        return { success: false, error: 'Asset price not available' };
    }
    if (!company.portfolio || typeof company.portfolio !== 'object') {
        company.portfolio = createEmptyPortfolio();
    }
    const order: InvestmentOrder = { asset, type: 'market', side, amount };
    const result = executeMarketOrder(company, order, macro, companies);
    return result.success ? { success: true } : { success: false, error: result.error };
}

function resolveOrderPrice(
    order: InvestmentOrder,
    macro: MacroState,
    companies: Map<string, Company>
): { price: number; error?: string } {
    if (typeof order.asset === 'string') {
        const price = getAssetPrice(order.asset, macro);
        if (price <= 0) return { price: 0, error: `Invalid asset price for ${order.asset}` };
        return { price };
    }
    const targetCompany = getCompanyByFounderId(companies, order.asset.playerId);
    if (!targetCompany) return { price: 0, error: 'Target company not found' };
    return { price: targetCompany.sharePrice };
}

/** Trade execution scarcity multiplier. MarketUpdater uses different formula for daily return premium. */
function applyBtcScarcityPricing(
    basePrice: number,
    orderAmount: number,
    macro: MacroState,
    companies: Map<string, Company>
): { price: number; quantity: number } {
    const { available, maxGameHoldings, totalHeld } = getBtcSupplyInfo(macro, companies);
    const utilization = maxGameHoldings > 0 ? Math.min(1, totalHeld / maxGameHoldings) : 0;
    const scarcityMultiplier = Math.max(1, BTC_SCARCITY_BASE_MULTIPLIER * Math.pow(utilization, BTC_SCARCITY_EXPONENT));
    const criticalMultiplier = utilization >= BTC_SCARCITY_CRITICAL_UTILIZATION ? BTC_SCARCITY_CRITICAL_MULTIPLIER : 1;
    const price = basePrice * scarcityMultiplier * criticalMultiplier;
    let quantity = orderAmount / price;
    if (available > 0) quantity = Math.min(quantity, available);
    return { price, quantity };
}

function executeBuy(
    company: Company,
    order: InvestmentOrder,
    price: number,
    quantity: number,
    portfolio: Portfolio
): { error?: string } {
    const cost = quantity * price;
    if (company.cash < cost) return { error: 'Insufficient cash' };
    company.cash -= cost;
    if (typeof order.asset === 'string') {
        portfolio[order.asset] += quantity;
    } else {
        const current = portfolio.player_companies.get(order.asset.playerId) || 0;
        portfolio.player_companies.set(order.asset.playerId, current + quantity);
    }
    return {};
}

function executeSell(
    company: Company,
    order: InvestmentOrder,
    price: number,
    quantity: number,
    portfolio: Portfolio
): { error?: string } {
    if (typeof order.asset === 'string') {
        if (portfolio[order.asset] < quantity) return { error: `Insufficient ${order.asset} holdings` };
        portfolio[order.asset] -= quantity;
    } else {
        const current = portfolio.player_companies.get(order.asset.playerId) || 0;
        if (current < quantity) return { error: 'Insufficient shares' };
        portfolio.player_companies.set(order.asset.playerId, current - quantity);
    }
    company.cash += quantity * price;
    return {};
}

function applyLargeBtcTradeImpact(
    side: 'buy' | 'sell',
    quantity: number,
    macro: MacroState,
    companies: Map<string, Company>
): void {
    if (quantity < LARGE_BTC_TRADE_THRESHOLD) return;
    const { maxGameHoldings } = getBtcSupplyInfo(macro, companies);
    const totalHeldNow = getTotalBitcoinHeld(companies);
    const preTradeHeld = side === 'buy' ? totalHeldNow - quantity : totalHeldNow + quantity;
    const utilization = maxGameHoldings > 0 ? Math.min(2, preTradeHeld / maxGameHoldings) : 0;
    const utilizationBoost =
        utilization > BTC_UTILIZATION_IMPACT_BOOST_THRESHOLD
            ? 1 + (utilization - BTC_UTILIZATION_IMPACT_BOOST_THRESHOLD) * BTC_UTILIZATION_IMPACT_BOOST_STRENGTH
            : 1;
    const clampedImpact = Math.min(
        (quantity / LARGE_BTC_TRADE_THRESHOLD) * BTC_TRADE_IMPACT_PER_THRESHOLD * utilizationBoost,
        BTC_MAX_TRADE_IMPACT
    );
    const currentBtcPrice = macro.assetPrices.bitcoin ?? 0;
    if (currentBtcPrice <= 0) return;
    if (side === 'buy') {
        macro.assetPrices.bitcoin = currentBtcPrice * (1 + clampedImpact);
    } else {
        macro.assetPrices.bitcoin = Math.max(0.01, currentBtcPrice * (1 - clampedImpact));
    }
}

function executeMarketOrder(
    company: Company,
    order: InvestmentOrder,
    macro: MacroState,
    companies: Map<string, Company>
): { success: boolean; error?: string; executedPrice?: number; quantity?: number } {
    const resolved = resolveOrderPrice(order, macro, companies);
    if (resolved.error) return { success: false, error: resolved.error };

    let price = resolved.price;
    let quantity: number;

    const portfolio = company.portfolio as Portfolio;

    if (order.side === 'buy') {
        quantity = order.amount / price;
        if (typeof order.asset === 'string' && order.asset === 'bitcoin') {
            const scarcity = applyBtcScarcityPricing(price, order.amount, macro, companies);
            price = scarcity.price;
            quantity = scarcity.quantity;
        }
        const buyResult = executeBuy(company, order, price, quantity, portfolio);
        if (buyResult.error) return { success: false, error: buyResult.error };
    } else {
        quantity = order.amount;
        const sellResult = executeSell(company, order, price, quantity, portfolio);
        if (sellResult.error) return { success: false, error: sellResult.error };
    }

    if (typeof order.asset === 'string' && order.asset === 'bitcoin') {
        applyLargeBtcTradeImpact(order.side, quantity, macro, companies);
    }

    return { success: true, executedPrice: price, quantity };
}

/**
 * Check if a limit order should execute
 */
function shouldExecuteLimitOrder(order: InvestmentOrder, macro: MacroState, companies: Map<string, Company>): boolean {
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
export function processInvestmentOrders(company: Company, macro: MacroState, companies: Map<string, Company>): void {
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
