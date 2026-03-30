// Investment order processing and portfolio management

import type { Company, MacroState, InvestmentOrder, Portfolio } from '$lib/game/types';
import type { TradableAsset } from '$lib/game/types/events';
import { getCompanyByFounderId } from '$lib/game/utils/companyUtils';
import { isTradableAsset, getAssetPrice } from './assetKeys';
import { isFiatOrTransitional } from './monetaryStandard';
import {
    BTC_PRE_TRADE_IMPACT_FRACTION,
    BTC_TRADE_FEE_RATE,
    BTC_BUY_EXECUTION_BATCH_BTC,
    BTC_BUY_SLICE_BUDGET_EPSILON,
    BTC_BUY_SLICE_BUDGET_HEADROOM,
    LARGE_BTC_TRADE_THRESHOLD,
    BTC_FLOW_PREMIUM_BUY_FROM_IMPACT,
    BTC_FLOW_PREMIUM_SELL_FROM_IMPACT,
    BTC_FLOW_PREMIUM_MAX_ABS_ANNUAL
} from '$lib/game/constants/gameConstants';
import {
    applyBtcScarcityPricing,
    applyLargeBtcTradeImpact,
    getBtcEffectiveBasePriceForBuy,
    computeBtcTradeImpact
} from './bitcoin';
import { calculatePortfolioValue, createEmptyPortfolio } from './investments/portfolio';
import { resolveTradableQuote } from './investments/quotes';
import { shouldExecuteLimitOrder } from './investments/limitOrders';
import { markCompletedAiStrategies } from './investments/aiStrategies';
export { calculatePortfolioValue, createEmptyPortfolio } from './investments/portfolio';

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
): { success: boolean; error?: string; quantity?: number; executedPrice?: number } {
    if (typeof quantity !== 'number' || quantity <= 0) return { success: false, error: 'Invalid quantity' };
    const targetCompany = getCompanyByFounderId(companies, founderId);
    if (!targetCompany) return { success: false, error: 'Company not found' };
    if (targetCompany.status !== 'active')
        return { success: false, error: 'Cannot sell stake in an acquired or bankrupt company' };
    if (!company.portfolio || typeof company.portfolio !== 'object') {
        company.portfolio = createEmptyPortfolio();
    }
    const current = company.portfolio.player_companies.get(founderId) || 0;
    if (quantity > current) return { success: false, error: 'Insufficient shares' };
    const order: InvestmentOrder = {
        asset: { type: 'player_company', playerId: founderId },
        type: 'market',
        side: 'sell',
        amount: quantity
    };
    const result = executeMarketOrder(company, order, macro, companies);
    if (!result.success) return { success: false, error: result.error };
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
    const quote = resolveTradableQuote(order.asset, macro, companies);
    if (quote.error) return { price: 0, error: quote.error };
    return { price: quote.price };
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
        if (portfolio[order.asset] < quantity) return { error: `Insufficient ${order.asset} holdings` };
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

function executeBtcBuy(
    company: Company,
    order: InvestmentOrder,
    initialBasePrice: number,
    macro: MacroState,
    companies: Map<string, Company>
): { success: boolean; error?: string; executedPrice?: number; quantity?: number } {
    const spendAmount = Math.min(order.amount, company.cash);
    if (spendAmount <= 0) return { success: false, error: 'Insufficient cash' };
    const spendAfterFee = spendAmount * (1 - BTC_TRADE_FEE_RATE);
    const portfolio = company.portfolio as Portfolio;

    let remainingBudget = spendAfterFee;
    let totalQuantity = 0;
    let totalCost = 0;

    while (remainingBudget > BTC_BUY_SLICE_BUDGET_EPSILON) {
        const basePriceSlice =
            macro.assetPrices.bitcoin > 0 ? macro.assetPrices.bitcoin : initialBasePrice;
        const sliceBudgetCap =
            BTC_BUY_EXECUTION_BATCH_BTC * basePriceSlice * BTC_BUY_SLICE_BUDGET_HEADROOM;
        const sliceBudget = Math.min(remainingBudget, sliceBudgetCap);
        if (sliceBudget <= 0) break;

        const btcBasePrice = getBtcEffectiveBasePriceForBuy(basePriceSlice, sliceBudget, macro, companies);
        const scarcity = applyBtcScarcityPricing(btcBasePrice, sliceBudget, macro, companies);
        let price = scarcity.price;
        let quantity = scarcity.quantity;
        quantity = Math.min(quantity, BTC_BUY_EXECUTION_BATCH_BTC);
        quantity = Math.min(quantity, Math.floor(remainingBudget / price));

        if (quantity < 1 && remainingBudget > 0) {
            quantity = 1;
            price = remainingBudget;
        }
        if (quantity < 1) break;

        const buyResult = executeBuy(company, order, price, quantity, portfolio);
        if (buyResult.error) return { success: false, error: buyResult.error };

        const sliceCost = quantity * price;
        totalQuantity += quantity;
        totalCost += sliceCost;
        remainingBudget -= sliceCost;

        const spot = macro.assetPrices.bitcoin ?? 0;
        macro.assetPrices.bitcoin = Math.max(spot, price);
    }

    company.cash -= spendAmount - totalCost;
    if (totalQuantity < 1) return { success: false, error: 'Insufficient cash' };

    return { success: true, executedPrice: totalCost / totalQuantity, quantity: totalQuantity };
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
): { success: boolean; error?: string; executedPrice?: number; quantity?: number } {
    const resolved = resolveOrderPrice(order, macro, companies);
    if (resolved.error) return { success: false, error: resolved.error };

    let price = resolved.price;
    let quantity: number;
    const portfolio = company.portfolio as Portfolio;
    const postImpactFraction = 1 - BTC_PRE_TRADE_IMPACT_FRACTION;
    const isBtc = typeof order.asset === 'string' && order.asset === 'bitcoin';

    if (order.side === 'buy') {
        if (isBtc) {
            const btcResult = executeBtcBuy(company, order, price, macro, companies);
            if (!btcResult.success) return { success: false, error: btcResult.error };
            price = btcResult.executedPrice!;
            quantity = btcResult.quantity!;
        } else {
            const spendAmount = Math.min(order.amount, company.cash);
            if (spendAmount <= 0) return { success: false, error: 'Insufficient cash' };
            quantity = spendAmount / price;
            const buyResult = executeBuy(company, order, price, quantity, portfolio);
            if (buyResult.error) return { success: false, error: buyResult.error };
        }
    } else {
        quantity = order.amount;
        if (isBtc) {
            const sellResult = executeBtcSell(company, order, price, quantity, portfolio, macro, companies);
            if (sellResult.error) return { success: false, error: sellResult.error };
            price = sellResult.executedPrice!;
        } else {
            const sellResult = executeSell(company, order, price, quantity, portfolio);
            if (sellResult.error) return { success: false, error: sellResult.error };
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
