// Bitcoin expected return and scarcity premium

import type { MacroState } from '$lib/game/types';
import { EXTERNAL_BTC_HOLDING_FRACTION, BTC_AVAILABLE_SUPPLY } from '$lib/game/constants/gameConstants';
import {
    SCARCITY_PREMIUM_CAP,
    AI_DEMAND_PREMIUM_CAP,
    BTC_SCARCITY_THRESHOLD,
    BTC_SCARCITY_STRENGTH,
    BTC_SCARCITY_HIGH_UTIL,
    BTC_SCARCITY_HIGH_UTIL_STRENGTH,
    RETURN_FEAR_WEIGHT,
    RETURN_FIAT_CONFIDENCE_WEIGHT,
    RETURN_REAL_RATE_WEIGHT,
    RETURN_GDP_WEIGHT,
    RETURN_SENTIMENT_NEUTRAL,
    RETURN_SENTIMENT_WEIGHT,
    RETURN_AI_PRODUCTIVITY_WEIGHT,
    RETURN_FEAR_RISK_OFF_THRESHOLD,
    RETURN_FEAR_RISK_ON_THRESHOLD,
    RETURN_SENTIMENT_RISK_OFF_THRESHOLD,
    RETURN_SENTIMENT_RISK_ON_THRESHOLD,
    RETURN_GOLD_WEIGHT_RISK_OFF,
    RETURN_GOLD_WEIGHT_RISK_ON,
    RETURN_GOLD_WEIGHT_NEUTRAL,
    RETURN_ADOPTION_COMPONENT_COEFF,
    RETURN_SCARCITY_SQRT_COEFF,
    RETURN_SCARCITY_ADOPTION_BLEND_BASE,
    RETURN_ADOPTION_SCARCITY_QUADRATIC,
    RETURN_AI_DEMAND_EXPONENT,
    RETURN_BTC_BASELINE_PRICE,
    RETURN_ADJUSTMENT_FLOOR,
    RETURN_ADJUSTMENT_CAP
} from './constants';
import { getLateFiatBitcoinHedgeRegimeWeight } from './lateFiatHedge';
import { getHalvingCycleBoost } from './returnHalving';
import { computeBtcMeanReversion } from './returnMeanReversion';
import { computeWealthShareAnchor } from './returnWealthAnchor';

export { getHalvingCycleBoost } from './returnHalving';
export { getLateFiatBitcoinHedgeRegimeWeight } from './lateFiatHedge';

/**
 * Annual return premium from utilization scarcity.
 * MarketUpdater: daily return premium. investments: trade execution uses a different formula.
 */
export function getBtcScarcityUtilizationPremium(utilization: number): number {
    const excessUtil = Math.max(0, (utilization - BTC_SCARCITY_THRESHOLD) / (1 - BTC_SCARCITY_THRESHOLD));
    let premium = BTC_SCARCITY_STRENGTH * excessUtil * excessUtil;
    if (utilization > BTC_SCARCITY_HIGH_UTIL) {
        const highExcess = (utilization - BTC_SCARCITY_HIGH_UTIL) / (1 - BTC_SCARCITY_HIGH_UTIL);
        premium += BTC_SCARCITY_HIGH_UTIL_STRENGTH * highExcess * highExcess;
    }
    return Math.min(1, premium);
}

function computeGoldLikeComponent(macro: MacroState): number {
    const btcRealRate = macro.interestRate - macro.inflationRate;
    const normalizedFear = macro.fearIndex / 100;
    return (
        normalizedFear * RETURN_FEAR_WEIGHT +
        (1 - macro.fiatConfidence / 100) * RETURN_FIAT_CONFIDENCE_WEIGHT +
        -btcRealRate * RETURN_REAL_RATE_WEIGHT
    );
}

function computeTechLikeComponent(macro: MacroState): number {
    return (
        macro.gdpGrowthRate * RETURN_GDP_WEIGHT +
        (macro.marketSentiment - RETURN_SENTIMENT_NEUTRAL) * RETURN_SENTIMENT_WEIGHT +
        macro.aiProductivityGain * RETURN_AI_PRODUCTIVITY_WEIGHT
    );
}

function getGoldWeight(macro: MacroState): number {
    if (
        macro.fearIndex > RETURN_FEAR_RISK_OFF_THRESHOLD ||
        macro.marketSentiment < RETURN_SENTIMENT_RISK_OFF_THRESHOLD
    ) {
        return RETURN_GOLD_WEIGHT_RISK_OFF;
    }
    if (macro.fearIndex < RETURN_FEAR_RISK_ON_THRESHOLD && macro.marketSentiment > RETURN_SENTIMENT_RISK_ON_THRESHOLD) {
        return RETURN_GOLD_WEIGHT_RISK_ON;
    }
    return RETURN_GOLD_WEIGHT_NEUTRAL;
}

function computeHybridReturn(goldLike: number, techLike: number, goldWeight: number): number {
    return goldLike * goldWeight + techLike * (1 - goldWeight);
}

function computeScarcityPremium(macro: MacroState, adoptionFactor: number): number {
    const yearsForScarcity = macro.yearsElapsed + macro.yearsOnBtcStandard;
    const sqrtPart = Math.min(SCARCITY_PREMIUM_CAP, RETURN_SCARCITY_SQRT_COEFF * Math.sqrt(yearsForScarcity));
    const blend = RETURN_SCARCITY_ADOPTION_BLEND_BASE + adoptionFactor * RETURN_SCARCITY_ADOPTION_BLEND_BASE;
    return sqrtPart * blend;
}

/**
 * Bitcoin expected return adjustment (annual). Caller must pass aiWorkforcePct to avoid importing macro.
 */
export function calculateBitcoinReturnAdjustment(
    macro: MacroState,
    currentPrice: number,
    gameYear: number,
    aiWorkforcePct: number
): number {
    const adoptionFactor = macro.bitcoinAdoption / 100;
    const goldLike = computeGoldLikeComponent(macro);
    const techLike = computeTechLikeComponent(macro);
    const goldWeight = getGoldWeight(macro);
    const hybrid = computeHybridReturn(goldLike, techLike, goldWeight);
    const adoptionComponent = adoptionFactor * RETURN_ADOPTION_COMPONENT_COEFF;
    const halvingBoost = getHalvingCycleBoost(gameYear);
    const scarcityPremium = computeScarcityPremium(macro, adoptionFactor);
    const adoptionScarcityPremium = adoptionFactor * adoptionFactor * RETURN_ADOPTION_SCARCITY_QUADRATIC;
    const aiDemandPremium = Math.pow(aiWorkforcePct, RETURN_AI_DEMAND_EXPONENT) * AI_DEMAND_PREMIUM_CAP;
    const btcBaseline = macro.initialBitcoinPrice ?? RETURN_BTC_BASELINE_PRICE;
    const btcInflationAdjusted = btcBaseline * (1 + macro.cumulativeInflation);
    const btcPriceRatio = btcInflationAdjusted > 0 ? currentPrice / btcInflationAdjusted : 0;
    const btcMeanReversion = computeBtcMeanReversion(macro, btcPriceRatio);
    const wealthShareAnchor = computeWealthShareAnchor(macro, currentPrice, adoptionFactor);
    const supply = macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
    const utilization = maxGameHoldings > 0 ? (macro.companyBtcHoldings ?? 0) / maxGameHoldings : 0;
    const scarcityUtilizationPremium = getBtcScarcityUtilizationPremium(utilization);

    const lateFiatHedgeW = getLateFiatBitcoinHedgeRegimeWeight(macro);
    const inflationHedgePremium =
        lateFiatHedgeW * (0.42 * macro.inflationRate + 0.065 * Math.min(1.2, macro.cumulativeInflation ?? 0));

    const raw =
        hybrid +
        adoptionComponent +
        halvingBoost +
        scarcityPremium +
        adoptionScarcityPremium +
        aiDemandPremium +
        btcMeanReversion +
        wealthShareAnchor +
        scarcityUtilizationPremium +
        inflationHedgePremium;
    return Math.max(RETURN_ADJUSTMENT_FLOOR, Math.min(RETURN_ADJUSTMENT_CAP, raw));
}
