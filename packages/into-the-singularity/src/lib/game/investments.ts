// Investment order processing and portfolio management

import type { Company, MacroState } from './types';
import type { TradableAsset } from './MarketUpdater';

export interface InvestmentOrder {
    asset: TradableAsset | { type: 'player_company'; playerId: string };
    type: 'market' | 'limit';
    side: 'buy' | 'sell';
    amount: number; // Dollar amount for buy, quantity for sell
    limitPrice?: number;
}

export interface Portfolio {
    stock_index: number;
    bond_index: number;
    gold: number;
    bitcoin: number;
    real_estate: number;
    player_companies: Map<string, number>; // playerId -> shares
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
    for (const [playerId, shares] of portfolio.player_companies) {
        const company = companies.get(playerId);
        if (company) {
            total += shares * company.sharePrice;
        }
    }
    
    return total;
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
        // Standard asset
        price = macro.assetPrices[order.asset] || 0;
        if (price <= 0) {
            return { success: false, error: `Invalid asset price for ${order.asset}` };
        }
    } else {
        // Player company
        const targetCompany = companies.get(order.asset.playerId);
        if (!targetCompany) {
            return { success: false, error: 'Target company not found' };
        }
        price = targetCompany.sharePrice;
    }
    
    if (order.side === 'buy') {
        // Buy: amount is dollar amount
        quantity = order.amount / price;
        
        if (company.cash < order.amount) {
            return { success: false, error: 'Insufficient cash' };
        }
        
        company.cash -= order.amount;
        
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
        currentPrice = macro.assetPrices[order.asset] || 0;
    } else {
        const targetCompany = companies.get(order.asset.playerId);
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

