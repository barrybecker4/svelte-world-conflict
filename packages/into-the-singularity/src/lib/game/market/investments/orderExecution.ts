import type { Company, InvestmentOrder, Portfolio } from '#lib/game/types.js';
import type { InvestmentTradeFailureReason } from './tradeTypes';
import { tradeFailureMessage } from './tradeTypes';

export type OrderFillOk = Record<string, never>;
export type OrderFillErr = { error: string; reason: InvestmentTradeFailureReason };
export type OrderFillResult = OrderFillOk | OrderFillErr;

export function executeBuy(
    company: Company,
    order: InvestmentOrder,
    price: number,
    quantity: number,
    portfolio: Portfolio
): OrderFillResult {
    const cost = quantity * price;
    if (cost > company.cash) {
        const reason: InvestmentTradeFailureReason = 'insufficient_cash';
        return { error: tradeFailureMessage(reason), reason };
    }
    if (cost <= 0) {
        const reason: InvestmentTradeFailureReason = 'insufficient_cash';
        return { error: tradeFailureMessage(reason), reason };
    }
    company.cash -= cost;
    if (typeof order.asset === 'string') {
        portfolio[order.asset] += quantity;
        return {};
    }
    const current = portfolio.player_companies.get(order.asset.playerId) || 0;
    portfolio.player_companies.set(order.asset.playerId, current + quantity);
    return {};
}

export function executeSell(
    company: Company,
    order: InvestmentOrder,
    price: number,
    quantity: number,
    portfolio: Portfolio
): OrderFillResult {
    if (typeof order.asset === 'string') {
        if (portfolio[order.asset] < quantity) {
            const reason: InvestmentTradeFailureReason = 'insufficient_holdings';
            return {
                error: tradeFailureMessage(reason, { tradableAsset: order.asset }),
                reason
            };
        }
        portfolio[order.asset] -= quantity;
        company.cash += quantity * price;
        return {};
    }
    const current = portfolio.player_companies.get(order.asset.playerId) || 0;
    if (current < quantity) {
        const reason: InvestmentTradeFailureReason = 'insufficient_shares';
        return { error: tradeFailureMessage(reason), reason };
    }
    portfolio.player_companies.set(order.asset.playerId, current - quantity);
    company.cash += quantity * price;
    return {};
}
