import type { InvestmentOrder, WeeklyBudget } from '#lib/game/types.js';

export type SupportedPortfolioAsset = 'bitcoin' | 'stock_index' | 'bond_index' | 'gold' | 'real_estate';

export function createMarketBuyOrder(
    asset: SupportedPortfolioAsset,
    amount: number,
    strategyTag?: InvestmentOrder['strategyTag']
): InvestmentOrder {
    return {
        asset,
        type: 'market',
        side: 'buy',
        amount,
        strategyTag
    };
}

export function createMarketSellOrder(asset: SupportedPortfolioAsset, amount: number): InvestmentOrder {
    return {
        asset,
        type: 'market',
        side: 'sell',
        amount
    };
}

export function pushFractionalSellOrder(
    orders: WeeklyBudget['investmentOrders'],
    amountHeld: number,
    price: number,
    asset: SupportedPortfolioAsset,
    sellFraction: number
): void {
    if (amountHeld <= 0) return;
    if (price <= 0) return;

    const quantityToSell = Math.floor(amountHeld * sellFraction);
    if (quantityToSell <= 0) return;
    orders.push(createMarketSellOrder(asset, quantityToSell));
}
