// Investment order processing and portfolio management

import type { Company, MacroState, InvestmentOrder } from '#lib/game/types.js';
import type { TradableAsset } from '#lib/game/types/events/index.js';
import { getCompanyByFounderId } from '#lib/game/utils/companyUtils.js';
import { createEmptyPortfolio, calculatePortfolioValue } from './investments/portfolio';
import { ensurePortfolio } from './investments/portfolioInit';
import { guardImmediateTradableAssetTrade } from './investments/immediateTradeGuards';
import { executeMarketOrder } from './investments/marketOrderExecution';
import { shouldExecuteLimitOrder } from './investments/limitOrders';
import { markCompletedAiStrategies } from './investments/aiStrategies';
import { tradeFailureMessage, type ImmediateTradeResult } from './investments/tradeTypes';

export { calculatePortfolioValue, createEmptyPortfolio } from './investments/portfolio';
export { tradeFailureMessage } from './investments/tradeTypes';
export type { ImmediateTradeResult, InvestmentTradeFailureReason, TradeFailureContext } from './investments/tradeTypes';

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
        return { success: false, error: tradeFailureMessage('invalid_quantity'), reason: 'invalid_quantity' };
    }
    const targetCompany = getCompanyByFounderId(companies, founderId);
    if (!targetCompany) {
        return { success: false, error: tradeFailureMessage('target_not_found'), reason: 'target_not_found' };
    }
    if (targetCompany.status !== 'active') {
        return { success: false, error: tradeFailureMessage('target_inactive'), reason: 'target_inactive' };
    }
    const portfolio = ensurePortfolio(company);
    const current = portfolio.player_companies.get(founderId) || 0;
    if (quantity > current) {
        return { success: false, error: tradeFailureMessage('insufficient_shares'), reason: 'insufficient_shares' };
    }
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
    const executedIndices = new Set<number>();

    const tryExecuteOrder = (index: number, order: InvestmentOrder): void => {
        const result = executeMarketOrder(company, order, macro, companies);
        if (!result.success) return;
        markCompletedAiStrategies(company, order);
        executedIndices.add(index);
    };

    for (let i = 0; i < orders.length; i++) {
        if (orders[i].type === 'market') tryExecuteOrder(i, orders[i]);
    }

    for (let i = 0; i < orders.length; i++) {
        const order = orders[i];
        if (order.type === 'limit' && shouldExecuteLimitOrder(order, macro, companies)) {
            tryExecuteOrder(i, order);
        }
    }

    company.weeklyBudget.investmentOrders = orders.filter((_, i) => !executedIndices.has(i));
}
