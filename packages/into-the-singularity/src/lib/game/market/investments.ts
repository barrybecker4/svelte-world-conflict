// Investment order processing and portfolio management

import type { Company, MacroState, InvestmentOrder, Portfolio } from '$lib/game/types';
import type { TradableAsset } from '$lib/game/types/events';
import { getCompanyByFounderId } from '$lib/game/utils/companyUtils';
import { isTradableAsset, getAssetPrice } from './assetKeys';
import { isFiatOrTransitional } from './monetaryStandard';
import {
    BTC_PRE_TRADE_IMPACT_FRACTION,
    BTC_TRADE_FEE_RATE,
    LARGE_BTC_TRADE_THRESHOLD,
    BTC_FLOW_PREMIUM_BUY_FROM_IMPACT,
    BTC_FLOW_PREMIUM_SELL_FROM_IMPACT,
    BTC_FLOW_PREMIUM_MAX_ABS_ANNUAL
} from '$lib/game/constants/gameConstants';
import { applyLargeBtcTradeImpact, computeBtcTradeImpact } from './bitcoin';
import { executeBtcMarketBuy } from './investments/btcMarketBuy';
import { executeBuy, executeSell } from './investments/orderExecution';
import { calculatePortfolioValue, createEmptyPortfolio } from './investments/portfolio';
import { resolveTradableQuote } from './investments/quotes';
import { shouldExecuteLimitOrder } from './investments/limitOrders';
import { markCompletedAiStrategies } from './investments/aiStrategies';
import {
    tradeReasonFromBuySellError,
    tradeReasonFromQuoteError,
    type ImmediateTradeResult
} from './investments/tradeTypes';
export { calculatePortfolioValue, createEmptyPortfolio } from './investments/portfolio';
export type { ImmediateTradeResult, InvestmentTradeFailureReason } from './investments/tradeTypes';

/**
 * Execute an immediate sell of a stake in another company (player_company).
 * Used by the Markets page Sell UI. Quantity is in shares.
 */
export function executeImmediateStakeSell(
    company: Company,
    founderId: string,
    quantity: number,
    macro: MacroState,
    companies: Map<string, Company>
): ImmediateTradeResult {
    if (typeof quantity !== 'number' || quantity <= 0)
        return { success: false, error: 'Invalid quantity', reason: 'invalid_quantity' };
    const targetCompany = getCompanyByFounderId(companies, founderId);
    if (!targetCompany) return { success: false, error: 'Company not found', reason: 'target_not_found' };
    if (targetCompany.status !== 'active')
        return {
            success: false,
            error: 'Cannot sell stake in an acquired or bankrupt company',
            reason: 'target_inactive'
        };
    if (!company.portfolio || typeof company.portfolio !== 'object') {
        company.portfolio = createEmptyPortfolio();
    }
    const current = company.portfolio.player_companies.get(founderId) || 0;
    if (quantity > current) return { success: false, error: 'Insufficient shares', reason: 'insufficient_shares' };
    const order: InvestmentOrder = {
        asset: { type: 'player_company', playerId: founderId },
        type: 'market',
        side: 'sell',
        amount: quantity
    };
    const result = executeMarketOrder(company, order, macro, companies);
    if (!result.success) return { success: false, error: result.error, reason: result.reason };
    return {
        success: true,
        quantity: result.quantity,
        executedPrice: result.executedPrice
    };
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
): ImmediateTradeResult {
    if (!isTradableAsset(asset)) return { success: false, error: 'Invalid asset', reason: 'invalid_asset' };
    if (typeof amount !== 'number' || amount <= 0)
        return { success: false, error: 'Invalid amount', reason: 'invalid_amount' };
    if (side === 'buy' && asset === 'bitcoin' && macro.monetaryStandard === 'bitcoin') {
        return {
            success: false,
            error: 'Cannot buy bitcoin under bitcoin standard',
            reason: 'bitcoin_standard_buy_blocked'
        };
    }
    if (side === 'sell' && asset === 'bitcoin' && macro.monetaryStandard === 'bitcoin') {
        return {
            success: false,
            error: 'Cannot sell bitcoin under bitcoin standard',
            reason: 'bitcoin_standard_sell_blocked'
        };
    }
    if (asset === 'bond_index' && macro.monetaryStandard === 'bitcoin') {
        return {
            success: false,
            error: 'Bonds are not tradable under Bitcoin standard',
            reason: 'bonds_bitcoin_standard_blocked'
        };
    }
    if (!macro.assetPrices || getAssetPrice(asset as TradableAsset, macro) <= 0) {
        return { success: false, error: 'Asset price not available', reason: 'asset_price_unavailable' };
    }
    if (!company.portfolio || typeof company.portfolio !== 'object') {
        company.portfolio = createEmptyPortfolio();
    }
    const order: InvestmentOrder = { asset, type: 'market', side, amount };
    const result = executeMarketOrder(company, order, macro, companies);
    if (!result.success) return { success: false, error: result.error, reason: result.reason };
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
    const quote = resolveTradableQuote(order.asset, macro, companies);
    if (quote.error) return { price: 0, error: quote.error };
    return { price: quote.price };
}

function executeBtcSell(
    company: Company,
    order: InvestmentOrder,
    price: number,
    quantity: number,
    portfolio: Portfolio,
    macro: MacroState,
    companies: Map<string, Company>
): { error?: string; executedPrice?: number } {
    const preImpact = computeBtcTradeImpact('sell', quantity, macro, companies) * BTC_PRE_TRADE_IMPACT_FRACTION;
    const executedPrice = price * (1 - preImpact);
    const sellResult = executeSell(company, order, executedPrice, quantity, portfolio);
    if (sellResult.error) return sellResult;
    company.cash -= quantity * executedPrice * BTC_TRADE_FEE_RATE;
    return { executedPrice };
}

function bumpBtcFlowPremiumFromTrade(
    side: 'buy' | 'sell',
    quantity: number,
    macro: MacroState,
    companies: Map<string, Company>,
    postImpactFraction: number
): void {
    if (!isFiatOrTransitional(macro.monetaryStandard)) return;
    if (quantity < LARGE_BTC_TRADE_THRESHOLD) return;
    const impactShare = computeBtcTradeImpact(side, quantity, macro, companies) * postImpactFraction;
    const delta =
        impactShare * (side === 'buy' ? BTC_FLOW_PREMIUM_BUY_FROM_IMPACT : -BTC_FLOW_PREMIUM_SELL_FROM_IMPACT);
    const prev = macro.btcFlowPremiumAnnual ?? 0;
    macro.btcFlowPremiumAnnual = Math.max(
        -BTC_FLOW_PREMIUM_MAX_ABS_ANNUAL,
        Math.min(BTC_FLOW_PREMIUM_MAX_ABS_ANNUAL, prev + delta)
    );
}

function applyBtcPostTradeEffects(
    side: 'buy' | 'sell',
    quantity: number,
    macro: MacroState,
    companies: Map<string, Company>,
    postImpactFraction: number
): void {
    applyLargeBtcTradeImpact(side, quantity, macro, companies, postImpactFraction);
    bumpBtcFlowPremiumFromTrade(side, quantity, macro, companies, postImpactFraction);
}

function executeMarketOrder(
    company: Company,
    order: InvestmentOrder,
    macro: MacroState,
    companies: Map<string, Company>
): ImmediateTradeResult {
    const resolved = resolveOrderPrice(order, macro, companies);
    if (resolved.error)
        return {
            success: false,
            error: resolved.error,
            reason: tradeReasonFromQuoteError(resolved.error)
        };

    let price = resolved.price;
    let quantity: number;
    const portfolio = company.portfolio as Portfolio;
    const postImpactFraction = 1 - BTC_PRE_TRADE_IMPACT_FRACTION;
    const isBtc = typeof order.asset === 'string' && order.asset === 'bitcoin';

    if (order.side === 'buy') {
        if (isBtc) {
            const btcResult = executeBtcMarketBuy(company, order, price, macro, companies);
            if (!btcResult.success)
                return {
                    success: false,
                    error: btcResult.error,
                    reason: tradeReasonFromBuySellError(btcResult.error ?? '')
                };
            price = btcResult.executedPrice!;
            quantity = btcResult.quantity!;
        } else {
            const spendAmount = Math.min(order.amount, company.cash);
            if (spendAmount <= 0) return { success: false, error: 'Insufficient cash', reason: 'insufficient_cash' };
            quantity = spendAmount / price;
            const buyResult = executeBuy(company, order, price, quantity, portfolio);
            if (buyResult.error)
                return {
                    success: false,
                    error: buyResult.error,
                    reason: tradeReasonFromBuySellError(buyResult.error)
                };
        }
    } else {
        quantity = order.amount;
        if (isBtc) {
            const sellResult = executeBtcSell(company, order, price, quantity, portfolio, macro, companies);
            if (sellResult.error)
                return {
                    success: false,
                    error: sellResult.error,
                    reason: tradeReasonFromBuySellError(sellResult.error)
                };
            price = sellResult.executedPrice!;
        } else {
            const sellResult = executeSell(company, order, price, quantity, portfolio);
            if (sellResult.error)
                return {
                    success: false,
                    error: sellResult.error,
                    reason: tradeReasonFromBuySellError(sellResult.error)
                };
        }
    }

    if (isBtc) {
        applyBtcPostTradeEffects(order.side, quantity, macro, companies, postImpactFraction);
    }
    return { success: true, executedPrice: price, quantity };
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
