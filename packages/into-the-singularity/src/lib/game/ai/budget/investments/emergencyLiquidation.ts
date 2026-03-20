import type { WeeklyBudget } from '$lib/game/types';
import type { AIDecisionContext } from '../../shared/context';

const SELL_FRACTION_WHEN_CASH_POOR = 0.25;

type SupportedAsset = 'bitcoin' | 'stock_index' | 'bond_index' | 'gold' | 'real_estate';

function createSellOrder(asset: SupportedAsset, amount: number) {
    return {
        asset,
        type: 'market' as const,
        side: 'sell' as const,
        amount
    };
}

function pushSellOrder(
    orders: WeeklyBudget['investmentOrders'],
    amountHeld: number,
    price: number,
    asset: SupportedAsset
): void {
    if (amountHeld <= 0) return;
    if (price <= 0) return;

    const quantityToSell = Math.floor(amountHeld * SELL_FRACTION_WHEN_CASH_POOR);
    if (quantityToSell <= 0) return;
    orders.push(createSellOrder(asset, quantityToSell));
}

export function buildEmergencyLiquidationOrders(context: AIDecisionContext): WeeklyBudget['investmentOrders'] {
    const { company, macro } = context;
    const orders: WeeklyBudget['investmentOrders'] = [];
    const portfolio = company.portfolio;

    pushSellOrder(orders, portfolio.stock_index, macro.assetPrices.stockIndex, 'stock_index');
    pushSellOrder(orders, portfolio.gold, macro.assetPrices.gold, 'gold');
    pushSellOrder(orders, portfolio.bond_index, macro.assetPrices.bondIndex, 'bond_index');
    pushSellOrder(orders, portfolio.real_estate, macro.assetPrices.realEstate, 'real_estate');

    const hasLiquidNonBitcoinAssets =
        portfolio.stock_index > 0 ||
        portfolio.gold > 0 ||
        portfolio.bond_index > 0 ||
        portfolio.real_estate > 0;
    if (hasLiquidNonBitcoinAssets) return orders;

    pushSellOrder(orders, portfolio.bitcoin, macro.assetPrices.bitcoin, 'bitcoin');
    return orders;
}
