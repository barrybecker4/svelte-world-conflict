import type { WeeklyBudget } from '$lib/game/types';
import { calculateCashRatio } from '../percentages';
import type { AIDecisionContext } from '../../shared/context';

const SELL_FRACTION_WHEN_CASH_POOR = 0.25;
const PARTIAL_DE_RISK_SELL_FRACTION = 0.12;
const DE_RISK_MIN_CASH_RATIO = 0.06;
const DE_RISK_MAX_CASH_RATIO = 0.17;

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
    asset: SupportedAsset,
    sellFraction: number
): void {
    if (amountHeld <= 0) return;
    if (price <= 0) return;

    const quantityToSell = Math.floor(amountHeld * sellFraction);
    if (quantityToSell <= 0) return;
    orders.push(createSellOrder(asset, quantityToSell));
}

export function buildEmergencyLiquidationOrders(context: AIDecisionContext): WeeklyBudget['investmentOrders'] {
    const { company, macro } = context;
    const orders: WeeklyBudget['investmentOrders'] = [];
    const portfolio = company.portfolio;

    pushSellOrder(orders, portfolio.stock_index, macro.assetPrices.stockIndex, 'stock_index', SELL_FRACTION_WHEN_CASH_POOR);
    pushSellOrder(orders, portfolio.gold, macro.assetPrices.gold, 'gold', SELL_FRACTION_WHEN_CASH_POOR);
    pushSellOrder(orders, portfolio.bond_index, macro.assetPrices.bondIndex, 'bond_index', SELL_FRACTION_WHEN_CASH_POOR);
    pushSellOrder(orders, portfolio.real_estate, macro.assetPrices.realEstate, 'real_estate', SELL_FRACTION_WHEN_CASH_POOR);

    const hasLiquidNonBitcoinAssets =
        portfolio.stock_index > 0 || portfolio.gold > 0 || portfolio.bond_index > 0 || portfolio.real_estate > 0;
    if (hasLiquidNonBitcoinAssets) return orders;

    pushSellOrder(orders, portfolio.bitcoin, macro.assetPrices.bitcoin, 'bitcoin', SELL_FRACTION_WHEN_CASH_POOR);
    return orders;
}

/**
 * Trim non-bitcoin portfolio when cash is weak but above emergency liquidation threshold.
 */
export function buildPartialDeRiskOrders(context: AIDecisionContext): WeeklyBudget['investmentOrders'] {
    const cashRatio = calculateCashRatio(context.company);
    if (cashRatio < DE_RISK_MIN_CASH_RATIO || cashRatio >= DE_RISK_MAX_CASH_RATIO) return [];

    const { company, macro } = context;
    const portfolio = company.portfolio;
    const hasLiquidNonBitcoin =
        portfolio.stock_index > 0 ||
        portfolio.gold > 0 ||
        portfolio.bond_index > 0 ||
        portfolio.real_estate > 0;
    if (!hasLiquidNonBitcoin) return [];

    const orders: WeeklyBudget['investmentOrders'] = [];
    pushSellOrder(orders, portfolio.stock_index, macro.assetPrices.stockIndex, 'stock_index', PARTIAL_DE_RISK_SELL_FRACTION);
    pushSellOrder(orders, portfolio.gold, macro.assetPrices.gold, 'gold', PARTIAL_DE_RISK_SELL_FRACTION);
    pushSellOrder(orders, portfolio.bond_index, macro.assetPrices.bondIndex, 'bond_index', PARTIAL_DE_RISK_SELL_FRACTION);
    pushSellOrder(orders, portfolio.real_estate, macro.assetPrices.realEstate, 'real_estate', PARTIAL_DE_RISK_SELL_FRACTION);
    return orders;
}
