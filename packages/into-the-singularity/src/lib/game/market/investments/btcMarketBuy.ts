import type { Company, MacroState, InvestmentOrder, Portfolio } from '$lib/game/types';
import { BTC_TRADE_FEE_RATE, BTC_BUY_SLICE_BUDGET_EPSILON } from '$lib/game/constants/gameConstants';
import { computeNextBtcBuySlice } from './btcMarketBuySlice';
import { executeBuy } from './orderExecution';
import type { InvestmentTradeFailureReason } from './tradeTypes';
import { tradeFailureMessage } from './tradeTypes';

export function executeBtcMarketBuy(
    company: Company,
    order: InvestmentOrder,
    initialBasePrice: number,
    macro: MacroState,
    companies: Map<string, Company>
): {
    success: boolean;
    error?: string;
    reason?: InvestmentTradeFailureReason;
    executedPrice?: number;
    quantity?: number;
} {
    const spendAmount = Math.min(order.amount, company.cash);
    if (spendAmount <= 0) {
        const reason: InvestmentTradeFailureReason = 'insufficient_cash';
        return { success: false, error: tradeFailureMessage(reason), reason };
    }
    const spendAfterFee = spendAmount * (1 - BTC_TRADE_FEE_RATE);
    const portfolio = company.portfolio as Portfolio;

    let remainingBudget = spendAfterFee;
    let totalQuantity = 0;
    let totalCost = 0;

    while (remainingBudget > BTC_BUY_SLICE_BUDGET_EPSILON) {
        const basePriceSlice = macro.assetPrices.bitcoin > 0 ? macro.assetPrices.bitcoin : initialBasePrice;
        const slice = computeNextBtcBuySlice({
            remainingBudget,
            basePriceSlice,
            macro,
            companies
        });
        if (!slice) break;

        const buyResult = executeBuy(company, order, slice.price, slice.quantity, portfolio);
        if ('error' in buyResult && buyResult.error) {
            return { success: false, error: buyResult.error, reason: buyResult.reason };
        }

        totalQuantity += slice.quantity;
        totalCost += slice.cost;
        remainingBudget -= slice.cost;

        const spot = macro.assetPrices.bitcoin ?? 0;
        macro.assetPrices.bitcoin = Math.max(spot, slice.price);
    }

    company.cash -= spendAmount - totalCost;
    if (totalQuantity < 1) {
        const reason: InvestmentTradeFailureReason = 'insufficient_cash';
        return { success: false, error: tradeFailureMessage(reason), reason };
    }

    return { success: true, executedPrice: totalCost / totalQuantity, quantity: totalQuantity };
}
