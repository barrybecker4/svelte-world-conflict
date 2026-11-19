import type { Company, MacroState } from '#lib/game/types.js';
import { BTC_BUY_EXECUTION_BATCH_BTC, BTC_BUY_SLICE_BUDGET_HEADROOM } from '#lib/game/constants/gameConstants.js';
import { applyBtcScarcityPricing, getBtcEffectiveBasePriceForBuy } from '../bitcoin';

export type BtcBuySliceInput = {
    remainingBudget: number;
    basePriceSlice: number;
    macro: MacroState;
    companies: Map<string, Company>;
};

export type BtcBuySliceOk = { quantity: number; price: number; cost: number };

export function computeNextBtcBuySlice(input: BtcBuySliceInput): BtcBuySliceOk | null {
    const { remainingBudget, basePriceSlice, macro, companies } = input;
    const sliceBudgetCap = BTC_BUY_EXECUTION_BATCH_BTC * basePriceSlice * BTC_BUY_SLICE_BUDGET_HEADROOM;
    const sliceBudget = Math.min(remainingBudget, sliceBudgetCap);
    if (sliceBudget <= 0) return null;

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
    if (quantity < 1) return null;

    return { quantity, price, cost: quantity * price };
}
