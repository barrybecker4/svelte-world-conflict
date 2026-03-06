// Investment order processing and portfolio management

import type { Company, MacroState, InvestmentOrder, Portfolio } from '$lib/game/types';
import type { TradableAsset } from '$lib/game/types/events';
import { getCompanyByFounderId } from '$lib/game/utils/companyUtils';
import { isTradableAsset, getAssetPrice } from './assetKeys';
import {
    BTC_PRE_TRADE_IMPACT_FRACTION,
    BTC_TRADE_FEE_RATE
} from '$lib/game/constants/gameConstants';
import {
    applyBtcScarcityPricing,
    applyLargeBtcTradeImpact,
    getBtcEffectiveBasePriceForBuy,
    computeBtcTradeImpact
} from './bitcoin';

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
 * Calculate total portfolio value.
 * Under Bitcoin standard, returns BTC (asset prices are stored in BTC; Option A).
 * Under fiat/transitional, returns dollars.
 */
export function calculatePortfolioValue(
    portfolio: Portfolio,
    macro: MacroState,
    companies: Map<string, Company>
): number {
    let total = 0;

    if (macro.monetaryStandard === 'bitcoin') {
        total += portfolio.stock_index * macro.assetPrices.stockIndex;
        total += portfolio.bond_index * macro.assetPrices.bondIndex;
        total += portfolio.gold * macro.assetPrices.gold;
        total += portfolio.real_estate * macro.assetPrices.realEstate;
    } else {
        total += portfolio.stock_index * macro.assetPrices.stockIndex;
        total += portfolio.bond_index * macro.assetPrices.bondIndex;
        total += portfolio.gold * macro.assetPrices.gold;
        total += portfolio.bitcoin * macro.assetPrices.bitcoin;
        total += portfolio.real_estate * macro.assetPrices.realEstate;
    }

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
 * On success, returns quantity and executedPrice so the client can show actual fill.
 */
export function executeImmediateAssetTrade(
    company: Company,
    side: 'buy' | 'sell',
    asset: string,
    amount: number,
    macro: MacroState,
    companies: Map<string, Company>
): { success: boolean; error?: string; quantity?: number; executedPrice?: number } {
    if (!isTradableAsset(asset)) return { success: false, error: 'Invalid asset' };
    if (typeof amount !== 'number' || amount <= 0) return { success: false, error: 'Invalid amount' };
    if (side === 'buy' && asset === 'bitcoin' && macro.monetaryStandard === 'bitcoin') {
        return { success: false, error: 'Cannot buy bitcoin under bitcoin standard' };
    }
    if (side === 'sell' && asset === 'bitcoin' && macro.monetaryStandard === 'bitcoin') {
        return { success: false, error: 'Cannot sell bitcoin under bitcoin standard' };
    }
    if (asset === 'bond_index' && macro.monetaryStandard === 'bitcoin') {
        return { success: false, error: 'Bonds are not tradable under Bitcoin standard' };
    }
    if (!macro.assetPrices || getAssetPrice(asset as TradableAsset, macro) <= 0) {
        return { success: false, error: 'Asset price not available' };
    }
    if (!company.portfolio || typeof company.portfolio !== 'object') {
        company.portfolio = createEmptyPortfolio();
    }
    const order: InvestmentOrder = { asset, type: 'market', side, amount };
    const result = executeMarketOrder(company, order, macro, companies);
    if (!result.success) return { success: false, error: result.error };
    return {
        success: true,
        quantity: result.quantity,
        executedPrice: result.executedPrice
    };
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

function executeBuy(
    company: Company,
    order: InvestmentOrder,
    price: number,
    quantity: number,
    portfolio: Portfolio
): { error?: string } {
    // Use min(quantity*price, company.cash) to guard against floating-point overshoot.
    const cost = Math.min(quantity * price, company.cash);
    if (cost <= 0) return { error: 'Insufficient cash' };
    company.cash -= cost;
    if (typeof order.asset === 'string') {
        portfolio[order.asset] += quantity;
        return {};
    }
    const current = portfolio.player_companies.get(order.asset.playerId) || 0;
    portfolio.player_companies.set(order.asset.playerId, current + quantity);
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
        if (portfolio[order.asset] < quantity)
            return { error: `Insufficient ${order.asset} holdings` };
        portfolio[order.asset] -= quantity;
        company.cash += quantity * price;
        return {};
    }
    const current = portfolio.player_companies.get(order.asset.playerId) || 0;
    if (current < quantity) return { error: 'Insufficient shares' };
    portfolio.player_companies.set(order.asset.playerId, current - quantity);
    company.cash += quantity * price;
    return {};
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
    // Under Bitcoin standard, non-BTC asset prices are already in BTC (Option A)
    let quantity: number;

    const portfolio = company.portfolio as Portfolio;

    const postImpactFraction = 1 - BTC_PRE_TRADE_IMPACT_FRACTION;

    if (order.side === 'buy') {
        // Cap spend to available cash so we always do a partial purchase rather than reject.
        const spendAmount = Math.min(order.amount, company.cash);
        if (spendAmount <= 0) return { success: false, error: 'Insufficient cash' };

        const spendAfterFee =
            typeof order.asset === 'string' && order.asset === 'bitcoin'
                ? spendAmount * (1 - BTC_TRADE_FEE_RATE)
                : spendAmount;

        const basePrice = price;
        let btcBasePrice = price;
        if (typeof order.asset === 'string' && order.asset === 'bitcoin') {
            btcBasePrice = getBtcEffectiveBasePriceForBuy(price, spendAfterFee, macro, companies);
        }
        quantity = spendAfterFee / btcBasePrice;
        if (typeof order.asset === 'string' && order.asset === 'bitcoin') {
            const scarcity = applyBtcScarcityPricing(btcBasePrice, spendAfterFee, macro, companies);
            price = scarcity.price;
            quantity = scarcity.quantity;
            quantity = Math.min(quantity, Math.floor(spendAfterFee / price));
            if (quantity < 1 && spendAfterFee > 0) {
                quantity = 1;
                price = spendAfterFee;
            }
        }
        const buyResult = executeBuy(company, order, price, quantity, portfolio);
        if (buyResult.error) return { success: false, error: buyResult.error };

        if (typeof order.asset === 'string' && order.asset === 'bitcoin') {
            company.cash -= spendAmount - quantity * price;
        }

        if (typeof order.asset === 'string' && order.asset === 'bitcoin') {
            const scarcityDriven = quantity <= 1 || price > basePrice * 2;
            if (scarcityDriven) {
                macro.assetPrices.bitcoin = price;
            }
        }
    } else {
        quantity = order.amount;
        if (typeof order.asset === 'string' && order.asset === 'bitcoin') {
            const preImpact = computeBtcTradeImpact('sell', quantity, macro, companies) * BTC_PRE_TRADE_IMPACT_FRACTION;
            price = price * (1 - preImpact);
        }
        const sellResult = executeSell(company, order, price, quantity, portfolio);
        if (sellResult.error) return { success: false, error: sellResult.error };

        if (typeof order.asset === 'string' && order.asset === 'bitcoin') {
            company.cash -= quantity * price * BTC_TRADE_FEE_RATE;
        }
    }

    if (typeof order.asset === 'string' && order.asset === 'bitcoin') {
        applyLargeBtcTradeImpact(order.side, quantity, macro, companies, postImpactFraction);
    }

    return { success: true, executedPrice: price, quantity };
}

function markCompletedAiStrategies(company: Company, order: InvestmentOrder): void {
    if (order.strategyTag !== 'ai_bitcoin_standard_conversion') return;

    company.aiState = {
        ...company.aiState,
        bitcoinStandardConversionCompleted: true
    };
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
        return currentPrice <= order.limitPrice;
    }
    return currentPrice >= order.limitPrice;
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
                markCompletedAiStrategies(company, order);
                executedOrders.push(order);
            }
        }
    }

    // Check limit orders
    for (const order of orders) {
        if (order.type === 'limit' && shouldExecuteLimitOrder(order, macro, companies)) {
            const result = executeMarketOrder(company, order, macro, companies);
            if (result.success) {
                markCompletedAiStrategies(company, order);
                executedOrders.push(order);
            }
        }
    }

    // Remove executed orders
    company.weeklyBudget.investmentOrders = orders.filter(o => !executedOrders.includes(o));
}
