// Bitcoin supply, scarcity pricing, and large-trade price impact

import type { Company, MacroState } from '#lib/game/types.js';
import {
    BTC_SCARCITY_BASE_MULTIPLIER,
    BTC_SCARCITY_EXPONENT,
    BTC_SCARCITY_CRITICAL_UTILIZATION,
    BTC_SCARCITY_CRITICAL_MULTIPLIER,
    LARGE_BTC_TRADE_THRESHOLD,
    BTC_TRADE_IMPACT_PER_THRESHOLD,
    BTC_MAX_TRADE_IMPACT,
    BTC_PRE_TRADE_IMPACT_FRACTION,
    BTC_UTILIZATION_IMPACT_BOOST_THRESHOLD,
    BTC_UTILIZATION_IMPACT_BOOST_STRENGTH,
    BTC_MIN_FILL_WHEN_EXHAUSTED,
    BTC_LIQUIDITY_FLOOR,
    BTC_ORDER_SIZE_IMPACT_THRESHOLD,
    BTC_ORDER_SIZE_IMPACT_STRENGTH
} from '#lib/game/constants/gameConstants.js';
import { getMaxGameBtcHoldings } from './btcAllocableSupply';
import {
    aggregatePortfolioBtcExcludedFromInGameSupply,
    getPortfolioBitcoinBtcForSupplyAccounting
} from '#lib/game/company/btcSupplyAccounting.js';

/** Total BTC held by companies that counts against in-game allocable supply / utilization. */
export function getTotalBitcoinHeld(companies: Map<string, Company>): number {
    let total = 0;
    for (const c of companies.values()) {
        total += getPortfolioBitcoinBtcForSupplyAccounting(c);
    }
    return total;
}

export function getBtcSupplyInfo(
    macro: MacroState,
    companies: Map<string, Company>
): {
    available: number;
    maxGameHoldings: number;
    scarcityDenom: number;
    totalHeld: number;
    treasuryExcludedBtc: number;
} {
    const maxGameHoldings = getMaxGameBtcHoldings(macro);
    const treasuryExcludedBtc = aggregatePortfolioBtcExcludedFromInGameSupply(companies);
    const scarcityDenom = maxGameHoldings + treasuryExcludedBtc;
    const totalHeld = getTotalBitcoinHeld(companies);
    const available = Math.max(BTC_LIQUIDITY_FLOOR, scarcityDenom - totalHeld);
    return { available, maxGameHoldings, scarcityDenom, totalHeld, treasuryExcludedBtc };
}

/**
 * Fill fraction of order based on remaining allocable supply.
 * Scarcity ramps down earlier: 70% supply remains -> ~85% fill; 30% remains -> ~40% fill; 10% -> ~5% fill.
 */
function getScarcityFillFraction(availableRatio: number): number {
    if (availableRatio >= 0.7) return 0.85 + (availableRatio - 0.7) * 0.5;
    if (availableRatio >= 0.3) return 0.25 + (availableRatio - 0.3) * 1.5;
    if (availableRatio >= 0.1) return 0.05 + (availableRatio - 0.1) * 1.0;
    if (availableRatio > 0) return availableRatio * 0.5;
    return 0;
}

/**
 * Order-size-relative price multiplier. When a single order seeks a large fraction of available supply,
 * price rises (slippage). Prevents huge single orders at base price even when supply is abundant.
 */
function getOrderSizeImpactMultiplier(rawQuantity: number, available: number): number {
    if (available <= 0) return 1;
    const orderSizeRatio = rawQuantity / available;
    if (orderSizeRatio <= BTC_ORDER_SIZE_IMPACT_THRESHOLD) return 1;
    const excessRatio = orderSizeRatio - BTC_ORDER_SIZE_IMPACT_THRESHOLD;
    return 1 + BTC_ORDER_SIZE_IMPACT_STRENGTH * excessRatio;
}

function computeBtcScarcityExecutionPrice(
    basePrice: number,
    orderAmount: number,
    utilization: number,
    availableRatio: number,
    available: number
): { price: number; fillFraction: number } {
    const scarcityMultiplier = Math.max(1, BTC_SCARCITY_BASE_MULTIPLIER * Math.pow(utilization, BTC_SCARCITY_EXPONENT));
    const criticalMultiplier = utilization >= BTC_SCARCITY_CRITICAL_UTILIZATION ? BTC_SCARCITY_CRITICAL_MULTIPLIER : 1;
    let price = basePrice * scarcityMultiplier * criticalMultiplier;
    const rawQuantity = orderAmount / price;
    price *= getOrderSizeImpactMultiplier(rawQuantity, available);
    const fillFraction = getScarcityFillFraction(availableRatio);
    return { price, fillFraction };
}

function applyMinBtcFillWhenExhausted(
    price: number,
    quantity: number,
    orderAmount: number
): { price: number; quantity: number } {
    if (quantity >= 1 || orderAmount <= 0) return { price, quantity };
    const q = BTC_MIN_FILL_WHEN_EXHAUSTED;
    return { price: orderAmount / q, quantity: q };
}

/** Trade execution: fractional fills and scarcity pricing. Price rises as supply depletes; exhausted allows min 1 BTC at astronomical price. */
export function applyBtcScarcityPricing(
    basePrice: number,
    orderAmount: number,
    macro: MacroState,
    companies: Map<string, Company>
): { price: number; quantity: number } {
    const { available, scarcityDenom, totalHeld } = getBtcSupplyInfo(macro, companies);
    const utilization = scarcityDenom > 0 ? Math.min(1, totalHeld / scarcityDenom) : 0;
    const availableRatio = scarcityDenom > 0 ? available / scarcityDenom : 0;
    const { price, fillFraction } = computeBtcScarcityExecutionPrice(
        basePrice,
        orderAmount,
        utilization,
        availableRatio,
        available
    );
    const quantity = Math.min((orderAmount / price) * fillFraction, available);
    return applyMinBtcFillWhenExhausted(price, quantity, orderAmount);
}

/**
 * Compute the price impact fraction (0 to BTC_MAX_TRADE_IMPACT) for a trade of given quantity.
 * Uses pre-trade holdings for utilization (buy: totalHeld - quantity, sell: totalHeld + quantity).
 */
export function computeBtcTradeImpact(
    side: 'buy' | 'sell',
    quantity: number,
    macro: MacroState,
    companies: Map<string, Company>
): number {
    if (quantity < LARGE_BTC_TRADE_THRESHOLD) return 0;
    const { scarcityDenom } = getBtcSupplyInfo(macro, companies);
    const totalHeldNow = getTotalBitcoinHeld(companies);
    const preTradeHeld = side === 'buy' ? totalHeldNow - quantity : totalHeldNow + quantity;
    const rawUtilizationRatio = scarcityDenom > 0 ? preTradeHeld / scarcityDenom : 0;
    const utilization = Math.min(2, Math.max(0, rawUtilizationRatio));
    const utilizationBoost =
        utilization > BTC_UTILIZATION_IMPACT_BOOST_THRESHOLD
            ? 1 + (utilization - BTC_UTILIZATION_IMPACT_BOOST_THRESHOLD) * BTC_UTILIZATION_IMPACT_BOOST_STRENGTH
            : 1;
    return Math.min(
        (quantity / LARGE_BTC_TRADE_THRESHOLD) * BTC_TRADE_IMPACT_PER_THRESHOLD * utilizationBoost,
        BTC_MAX_TRADE_IMPACT
    );
}

/**
 * Effective base price for a buy order including pre-trade impact.
 * Use this so large orders see price rise before execution (reduces manipulation).
 * Order-size-relative impact is applied in applyBtcScarcityPricing to avoid double-counting.
 */
export function getBtcEffectiveBasePriceForBuy(
    basePrice: number,
    spendAmount: number,
    macro: MacroState,
    companies: Map<string, Company>
): number {
    if (basePrice <= 0) return basePrice;
    const estimatedQuantity = spendAmount / basePrice;
    if (estimatedQuantity < LARGE_BTC_TRADE_THRESHOLD) return basePrice;
    const preImpact = computeBtcTradeImpact('buy', estimatedQuantity, macro, companies) * BTC_PRE_TRADE_IMPACT_FRACTION;
    return basePrice * (1 + preImpact);
}

export function applyLargeBtcTradeImpact(
    side: 'buy' | 'sell',
    quantity: number,
    macro: MacroState,
    companies: Map<string, Company>,
    postFraction = 1
): void {
    if (quantity < LARGE_BTC_TRADE_THRESHOLD) return;
    const fullImpact = computeBtcTradeImpact(side, quantity, macro, companies);
    const impact = fullImpact * postFraction;
    if (impact <= 0) return;
    const currentBtcPrice = macro.assetPrices.bitcoin ?? 0;
    if (currentBtcPrice <= 0) return;
    if (side === 'buy') {
        macro.assetPrices.bitcoin = currentBtcPrice * (1 + impact);
    } else {
        macro.assetPrices.bitcoin = Math.max(0.01, currentBtcPrice * (1 - impact));
    }
}
