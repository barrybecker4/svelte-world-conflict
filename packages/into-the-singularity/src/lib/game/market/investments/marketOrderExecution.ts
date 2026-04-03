import type { Company, MacroState, InvestmentOrder, Portfolio } from '$lib/game/types';
import { isFiatOrTransitional } from '../monetaryStandard';
import {
    BTC_PRE_TRADE_IMPACT_FRACTION,
    BTC_TRADE_FEE_RATE,
    LARGE_BTC_TRADE_THRESHOLD,
    BTC_FLOW_PREMIUM_BUY_FROM_IMPACT,
    BTC_FLOW_PREMIUM_SELL_FROM_IMPACT,
    BTC_FLOW_PREMIUM_MAX_ABS_ANNUAL
} from '$lib/game/constants/gameConstants';
import { applyLargeBtcTradeImpact, computeBtcTradeImpact } from '../bitcoin';
import { executeBtcMarketBuy } from './btcMarketBuy';
import { executeBuy, executeSell } from './orderExecution';
import { resolveTradableQuote } from './quotes';
import { tradeReasonFromBuySellError, tradeReasonFromQuoteError, type ImmediateTradeResult } from './tradeTypes';

function resolveOrderPrice(
    order: InvestmentOrder,
    macro: MacroState,
    companies: Map<string, Company>
): { price: number; error?: string } {
    const quote = resolveTradableQuote(order.asset, macro, companies);
    if (quote.error) return { price: 0, error: quote.error };
    return { price: quote.price };
}

function executeBtcSell(
    company: Company,
    order: InvestmentOrder,
    price: number,
    quantity: number,
    portfolio: Portfolio,
    macro: MacroState,
    companies: Map<string, Company>
): { error?: string; executedPrice?: number } {
    const preImpact = computeBtcTradeImpact('sell', quantity, macro, companies) * BTC_PRE_TRADE_IMPACT_FRACTION;
    const executedPrice = price * (1 - preImpact);
    const sellResult = executeSell(company, order, executedPrice, quantity, portfolio);
    if (sellResult.error) return sellResult;
    company.cash -= quantity * executedPrice * BTC_TRADE_FEE_RATE;
    return { executedPrice };
}

function bumpBtcFlowPremiumFromTrade(
    side: 'buy' | 'sell',
    quantity: number,
    macro: MacroState,
    companies: Map<string, Company>,
    postImpactFraction: number
): void {
    if (!isFiatOrTransitional(macro.monetaryStandard)) return;
    if (quantity < LARGE_BTC_TRADE_THRESHOLD) return;
    const impactShare = computeBtcTradeImpact(side, quantity, macro, companies) * postImpactFraction;
    const delta =
        impactShare * (side === 'buy' ? BTC_FLOW_PREMIUM_BUY_FROM_IMPACT : -BTC_FLOW_PREMIUM_SELL_FROM_IMPACT);
    const prev = macro.btcFlowPremiumAnnual ?? 0;
    macro.btcFlowPremiumAnnual = Math.max(
        -BTC_FLOW_PREMIUM_MAX_ABS_ANNUAL,
        Math.min(BTC_FLOW_PREMIUM_MAX_ABS_ANNUAL, prev + delta)
    );
}

function applyBtcPostTradeEffects(
    side: 'buy' | 'sell',
    quantity: number,
    macro: MacroState,
    companies: Map<string, Company>,
    postImpactFraction: number
): void {
    applyLargeBtcTradeImpact(side, quantity, macro, companies, postImpactFraction);
    bumpBtcFlowPremiumFromTrade(side, quantity, macro, companies, postImpactFraction);
}

type MarketLegOk = { ok: true; price: number; quantity: number };
type MarketLegResult = MarketLegOk | { ok: false; result: ImmediateTradeResult };

function failFromQuote(error: string): ImmediateTradeResult {
    return { success: false, error, reason: tradeReasonFromQuoteError(error) };
}

function failFromBuySell(error: string): ImmediateTradeResult {
    return { success: false, error, reason: tradeReasonFromBuySellError(error) };
}

function runMarketBuyLeg(
    company: Company,
    order: InvestmentOrder,
    macro: MacroState,
    companies: Map<string, Company>,
    portfolio: Portfolio,
    initialPrice: number,
    isBtc: boolean
): MarketLegResult {
    if (isBtc) {
        const btcResult = executeBtcMarketBuy(company, order, initialPrice, macro, companies);
        if (!btcResult.success) {
            return { ok: false, result: failFromBuySell(btcResult.error ?? '') };
        }
        return { ok: true, price: btcResult.executedPrice!, quantity: btcResult.quantity! };
    }
    const spendAmount = Math.min(order.amount, company.cash);
    if (spendAmount <= 0) return { ok: false, result: failFromBuySell('Insufficient cash') };
    const quantity = spendAmount / initialPrice;
    const buyResult = executeBuy(company, order, initialPrice, quantity, portfolio);
    if (buyResult.error) return { ok: false, result: failFromBuySell(buyResult.error) };
    return { ok: true, price: initialPrice, quantity };
}

function runMarketSellLeg(
    company: Company,
    order: InvestmentOrder,
    macro: MacroState,
    companies: Map<string, Company>,
    portfolio: Portfolio,
    initialPrice: number,
    isBtc: boolean
): MarketLegResult {
    const quantity = order.amount;
    if (isBtc) {
        const sellResult = executeBtcSell(company, order, initialPrice, quantity, portfolio, macro, companies);
        if (sellResult.error) return { ok: false, result: failFromBuySell(sellResult.error) };
        return { ok: true, price: sellResult.executedPrice!, quantity };
    }
    const sellResult = executeSell(company, order, initialPrice, quantity, portfolio);
    if (sellResult.error) return { ok: false, result: failFromBuySell(sellResult.error) };
    return { ok: true, price: initialPrice, quantity };
}

export function executeMarketOrder(
    company: Company,
    order: InvestmentOrder,
    macro: MacroState,
    companies: Map<string, Company>
): ImmediateTradeResult {
    const resolved = resolveOrderPrice(order, macro, companies);
    if (resolved.error) return failFromQuote(resolved.error);

    const portfolio = company.portfolio as Portfolio;
    const postImpactFraction = 1 - BTC_PRE_TRADE_IMPACT_FRACTION;
    const isBtc = typeof order.asset === 'string' && order.asset === 'bitcoin';

    const leg =
        order.side === 'buy'
            ? runMarketBuyLeg(company, order, macro, companies, portfolio, resolved.price, isBtc)
            : runMarketSellLeg(company, order, macro, companies, portfolio, resolved.price, isBtc);

    if (!leg.ok) return leg.result;

    const { price, quantity } = leg;
    if (isBtc) {
        applyBtcPostTradeEffects(order.side, quantity, macro, companies, postImpactFraction);
    }
    return { success: true, executedPrice: price, quantity };
}
