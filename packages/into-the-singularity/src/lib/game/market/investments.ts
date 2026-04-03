// Investment order processing and portfolio management

import type { Company, MacroState, InvestmentOrder } from '$lib/game/types';
import type { TradableAsset } from '$lib/game/types/events';
import { getCompanyByFounderId } from '$lib/game/utils/companyUtils';
import { createEmptyPortfolio, calculatePortfolioValue } from './investments/portfolio';
import { ensurePortfolio } from './investments/portfolioInit';
import { guardImmediateTradableAssetTrade } from './investments/immediateTradeGuards';
import { executeMarketOrder } from './investments/marketOrderExecution';
import { shouldExecuteLimitOrder } from './investments/limitOrders';
import { markCompletedAiStrategies } from './investments/aiStrategies';
import type { ImmediateTradeResult } from './investments/tradeTypes';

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
    if (typeof quantity !== 'number' || quantity <= 0) {
        return { success: false, error: 'Invalid quantity', reason: 'invalid_quantity' };
    }
    const targetCompany = getCompanyByFounderId(companies, founderId);
    if (!targetCompany) return { success: false, error: 'Company not found', reason: 'target_not_found' };
    if (targetCompany.status !== 'active') {
        return {
            success: false,
            error: 'Cannot sell stake in an acquired or bankrupt company',
            reason: 'target_inactive'
        };
    }
    const portfolio = ensurePortfolio(company);
    const current = portfolio.player_companies.get(founderId) || 0;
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
    const guard = guardImmediateTradableAssetTrade(side, asset, amount, macro);
    if (guard) return guard;

    ensurePortfolio(company);
    const order: InvestmentOrder = { asset: asset as TradableAsset, type: 'market', side, amount };
    const result = executeMarketOrder(company, order, macro, companies);
    if (!result.success) return { success: false, error: result.error, reason: result.reason };
    return {
        success: true,
        quantity: result.quantity,
        executedPrice: result.executedPrice
    };
}

/**
 * Process investment orders for a company
 * Called weekly when budget is applied
 */
export function processInvestmentOrders(company: Company, macro: MacroState, companies: Map<string, Company>): void {
    ensurePortfolio(company);

    const orders = company.weeklyBudget.investmentOrders;
    const executedOrders: InvestmentOrder[] = [];

    const tryExecuteOrder = (order: InvestmentOrder): void => {
        const result = executeMarketOrder(company, order, macro, companies);
        if (!result.success) return;
        markCompletedAiStrategies(company, order);
        executedOrders.push(order);
    };

    for (const order of orders) {
        if (order.type === 'market') tryExecuteOrder(order);
    }

    for (const order of orders) {
        if (order.type === 'limit' && shouldExecuteLimitOrder(order, macro, companies)) {
            tryExecuteOrder(order);
        }
    }

    company.weeklyBudget.investmentOrders = orders.filter(o => !executedOrders.includes(o));
}
