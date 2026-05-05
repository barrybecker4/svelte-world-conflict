import type { Company, MacroState, InvestmentOrder, Portfolio } from '$lib/game/types';
import { isFiatOrTransitional } from '../monetaryStandard';
import {
    BTC_PRE_TRADE_IMPACT_FRACTION,
    BTC_TRADE_FEE_RATE,
    LARGE_BTC_TRADE_THRESHOLD,
    BTC_SMALL_BUY_VWAP_SYNC_MAX_RATIO,
    BTC_SMALL_BUY_SPOT_SYNC_CAP_MULT,
    BTC_FLOW_PREMIUM_BUY_FROM_IMPACT,
    BTC_FLOW_PREMIUM_SELL_FROM_IMPACT,
    BTC_FLOW_PREMIUM_MAX_ABS_ANNUAL
} from '$lib/game/constants/gameConstants';
import { applyLargeBtcTradeImpact, computeBtcTradeImpact } from '../bitcoin';
import { executeBtcMarketBuy } from './btcMarketBuy';
import { executeBuy, executeSell } from './orderExecution';
import { ensurePortfolio } from './portfolioInit';
import { resolveTradableQuote } from './quotes';
import { applyPortfolioBitcoinSellSupplyAccounting } from '$lib/game/company/btcSupplyAccounting';
import {
    tradeFailureMessage,
    type ImmediateTradeResult,
    type InvestmentTradeFailureReason,
    type TradeFailureContext
} from './tradeTypes';

function failTrade(reason: InvestmentTradeFailureReason, ctx?: TradeFailureContext): ImmediateTradeResult {
    return { success: false, error: tradeFailureMessage(reason, ctx), reason };
}

function executeBtcSell(
    company: Company,
    order: InvestmentOrder,
    price: number,
    quantity: number,
    portfolio: Portfolio,
    macro: MacroState,
    companies: Map<string, Company>
): { error?: string; executedPrice?: number; reason?: InvestmentTradeFailureReason } {
    const preImpact = computeBtcTradeImpact('sell', quantity, macro, companies) * BTC_PRE_TRADE_IMPACT_FRACTION;
    const executedPrice = price * (1 - preImpact);
    const sellResult = executeSell(company, order, executedPrice, quantity, portfolio);
    if ('error' in sellResult && sellResult.error) return sellResult;
    applyPortfolioBitcoinSellSupplyAccounting(company, quantity);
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

/**
 * After post-trade impact, optionally nudge global BTC spot from sub-threshold buy execution VWAP.
 * See bitcoinConstants BTC_SMALL_BUY_* for bounds.
 */
export function applySubThresholdBtcBuySpotSync(macro: MacroState, executionVwap: number, quantity: number): void {
    if (quantity <= 0 || quantity >= LARGE_BTC_TRADE_THRESHOLD) return;
    const cur = macro.assetPrices.bitcoin ?? 0;
    if (cur <= 0) return;
    if (quantity === 1 && executionVwap >= cur * 5) {
        macro.assetPrices.bitcoin = executionVwap;
    } else if (
        executionVwap >= cur * 1.001 &&
        executionVwap <= cur * BTC_SMALL_BUY_VWAP_SYNC_MAX_RATIO
    ) {
        macro.assetPrices.bitcoin = Math.min(executionVwap, cur * BTC_SMALL_BUY_SPOT_SYNC_CAP_MULT);
    }
}

type MarketLegOk = { ok: true; price: number; quantity: number };
type MarketLegResult = MarketLegOk | { ok: false; result: ImmediateTradeResult };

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
            return {
                ok: false,
                result: {
                    success: false,
                    error: btcResult.error!,
                    reason: btcResult.reason!
                }
            };
        }
        return { ok: true, price: btcResult.executedPrice!, quantity: btcResult.quantity! };
    }
    const spendAmount = Math.min(order.amount, company.cash);
    if (spendAmount <= 0) return { ok: false, result: failTrade('insufficient_cash') };
    const quantity = spendAmount / initialPrice;
    const buyResult = executeBuy(company, order, initialPrice, quantity, portfolio);
    if ('error' in buyResult && buyResult.error) {
        return { ok: false, result: { success: false, error: buyResult.error, reason: buyResult.reason } };
    }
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
        if (sellResult.error) {
            return {
                ok: false,
                result: { success: false, error: sellResult.error, reason: sellResult.reason! }
            };
        }
        return { ok: true, price: sellResult.executedPrice!, quantity };
    }
    const sellResult = executeSell(company, order, initialPrice, quantity, portfolio);
    if ('error' in sellResult && sellResult.error) {
        return { ok: false, result: { success: false, error: sellResult.error, reason: sellResult.reason } };
    }
    return { ok: true, price: initialPrice, quantity };
}

export function executeMarketOrder(
    company: Company,
    order: InvestmentOrder,
    macro: MacroState,
    companies: Map<string, Company>
): ImmediateTradeResult {
    const isBtcOrder = typeof order.asset === 'string' && order.asset === 'bitcoin';
    if (isBtcOrder && macro.monetaryStandard === 'bitcoin') {
        return failTrade(order.side === 'buy' ? 'bitcoin_standard_buy_blocked' : 'bitcoin_standard_sell_blocked');
    }

    const portfolio = ensurePortfolio(company);
    const quote = resolveTradableQuote(order.asset, macro, companies);
    if ('error' in quote) {
        return { success: false, error: quote.error, reason: quote.reason };
    }
    const postImpactFraction = 1 - BTC_PRE_TRADE_IMPACT_FRACTION;
    const isBtc = isBtcOrder;

    const leg =
        order.side === 'buy'
            ? runMarketBuyLeg(company, order, macro, companies, portfolio, quote.price, isBtc)
            : runMarketSellLeg(company, order, macro, companies, portfolio, quote.price, isBtc);

    if (!leg.ok) return leg.result;

    const { price, quantity } = leg;
    if (isBtc) {
        applyBtcPostTradeEffects(order.side, quantity, macro, companies, postImpactFraction);
        if (order.side === 'buy') {
            applySubThresholdBtcBuySpotSync(macro, price, quantity);
        }
    }
    return { success: true, executedPrice: price, quantity };
}
