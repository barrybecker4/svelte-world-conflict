import type { Company, MacroState, InvestmentOrder, Portfolio } from '$lib/game/types';
import {
    BTC_TRADE_FEE_RATE,
    BTC_BUY_EXECUTION_BATCH_BTC,
    BTC_BUY_SLICE_BUDGET_EPSILON,
    BTC_BUY_SLICE_BUDGET_HEADROOM
} from '$lib/game/constants/gameConstants';
import { applyBtcScarcityPricing, getBtcEffectiveBasePriceForBuy } from '../bitcoin';
import { executeBuy } from './orderExecution';

export function executeBtcMarketBuy(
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
        const basePriceSlice = macro.assetPrices.bitcoin > 0 ? macro.assetPrices.bitcoin : initialBasePrice;
        const sliceBudgetCap = BTC_BUY_EXECUTION_BATCH_BTC * basePriceSlice * BTC_BUY_SLICE_BUDGET_HEADROOM;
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
