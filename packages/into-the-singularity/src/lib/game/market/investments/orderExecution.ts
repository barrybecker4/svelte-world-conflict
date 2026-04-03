import type { Company, InvestmentOrder, Portfolio } from '$lib/game/types';

export function executeBuy(
    company: Company,
    order: InvestmentOrder,
    price: number,
    quantity: number,
    portfolio: Portfolio
): { error?: string } {
    const cost = quantity * price;
    if (cost > company.cash) return { error: 'Insufficient cash' };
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

export function executeSell(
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
