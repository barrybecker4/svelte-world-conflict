// Bitcoin supply, scarcity pricing, and large-trade price impact

import type { Company, MacroState } from '$lib/game/types';
import {
    EXTERNAL_BTC_HOLDING_FRACTION,
    BTC_AVAILABLE_SUPPLY,
    BTC_SCARCITY_BASE_MULTIPLIER,
    BTC_SCARCITY_EXPONENT,
    BTC_SCARCITY_CRITICAL_UTILIZATION,
    BTC_SCARCITY_CRITICAL_MULTIPLIER,
    LARGE_BTC_TRADE_THRESHOLD,
    BTC_TRADE_IMPACT_PER_THRESHOLD,
    BTC_MAX_TRADE_IMPACT,
    BTC_UTILIZATION_IMPACT_BOOST_THRESHOLD,
    BTC_UTILIZATION_IMPACT_BOOST_STRENGTH,
    BTC_MIN_FILL_WHEN_EXHAUSTED
} from '$lib/game/constants/gameConstants';

export function getTotalBitcoinHeld(companies: Map<string, Company>): number {
    let total = 0;
    for (const c of companies.values()) {
        total += c.portfolio?.bitcoin ?? 0;
    }
    return total;
}

export function getBtcSupplyInfo(
    macro: MacroState,
    companies: Map<string, Company>
): { available: number; maxGameHoldings: number; totalHeld: number } {
    const supply = macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
    const totalHeld = getTotalBitcoinHeld(companies);
    const available = Math.max(0, maxGameHoldings - totalHeld);
    return { available, maxGameHoldings, totalHeld };
}

/**
 * Fill fraction of order based on remaining allocable supply.
 * 60% supply remains -> ~90% fill; 10% remains -> ~2% fill; 0% -> min 1 BTC trickle.
 */
function getScarcityFillFraction(availableRatio: number): number {
    if (availableRatio >= 0.6) return 0.9 + (availableRatio - 0.6) * 0.25;
    if (availableRatio >= 0.1) return 0.02 + (availableRatio - 0.1) * 1.76;
    if (availableRatio > 0) return availableRatio * 0.2;
    return 0;
}

/** Trade execution: fractional fills and scarcity pricing. Price rises as supply depletes; exhausted allows min 1 BTC at astronomical price. */
export function applyBtcScarcityPricing(
    basePrice: number,
    orderAmount: number,
    macro: MacroState,
    companies: Map<string, Company>
): { price: number; quantity: number } {
    const { available, maxGameHoldings, totalHeld } = getBtcSupplyInfo(macro, companies);
    const utilization = maxGameHoldings > 0 ? Math.min(1, totalHeld / maxGameHoldings) : 0;
    const availableRatio = maxGameHoldings > 0 ? available / maxGameHoldings : 0;

    const scarcityMultiplier = Math.max(1, BTC_SCARCITY_BASE_MULTIPLIER * Math.pow(utilization, BTC_SCARCITY_EXPONENT));
    const criticalMultiplier = utilization >= BTC_SCARCITY_CRITICAL_UTILIZATION ? BTC_SCARCITY_CRITICAL_MULTIPLIER : 1;
    let price = basePrice * scarcityMultiplier * criticalMultiplier;

    let quantity: number;
    if (available > 0) {
        const rawQuantity = orderAmount / price;
        const fillFraction = getScarcityFillFraction(availableRatio);
        quantity = Math.min(rawQuantity * fillFraction, available);
    } else {
        quantity = BTC_MIN_FILL_WHEN_EXHAUSTED;
        price = orderAmount / quantity;
    }

    if (quantity < 1 && orderAmount > 0) {
        quantity = BTC_MIN_FILL_WHEN_EXHAUSTED;
        price = orderAmount / quantity;
    }

    return { price, quantity };
}

export function applyLargeBtcTradeImpact(
    side: 'buy' | 'sell',
    quantity: number,
    macro: MacroState,
    companies: Map<string, Company>
): void {
    if (quantity < LARGE_BTC_TRADE_THRESHOLD) return;
    const { maxGameHoldings } = getBtcSupplyInfo(macro, companies);
    const totalHeldNow = getTotalBitcoinHeld(companies);
    const preTradeHeld = side === 'buy' ? totalHeldNow - quantity : totalHeldNow + quantity;
    const utilization = maxGameHoldings > 0 ? Math.min(2, preTradeHeld / maxGameHoldings) : 0;
    const utilizationBoost =
        utilization > BTC_UTILIZATION_IMPACT_BOOST_THRESHOLD
            ? 1 + (utilization - BTC_UTILIZATION_IMPACT_BOOST_THRESHOLD) * BTC_UTILIZATION_IMPACT_BOOST_STRENGTH
            : 1;
    const clampedImpact = Math.min(
        (quantity / LARGE_BTC_TRADE_THRESHOLD) * BTC_TRADE_IMPACT_PER_THRESHOLD * utilizationBoost,
        BTC_MAX_TRADE_IMPACT
    );
    const currentBtcPrice = macro.assetPrices.bitcoin ?? 0;
    if (currentBtcPrice <= 0) return;
    if (side === 'buy') {
        macro.assetPrices.bitcoin = currentBtcPrice * (1 + clampedImpact);
    } else {
        macro.assetPrices.bitcoin = Math.max(0.01, currentBtcPrice * (1 - clampedImpact));
    }
}
