// Bitcoin expected return and scarcity premium

import type { MacroState } from '$lib/game/types';
import { EXTERNAL_BTC_HOLDING_FRACTION, BTC_AVAILABLE_SUPPLY } from '$lib/game/constants/gameConstants';
import { isFiatOrTransitional } from '../monetaryStandard';
import {
    HALVING_YEARS,
    BASE_HALVING_BOOST,
    HALVING_BOOST_YEARS_CAP,
    HALVING_CYCLE_PHASE_THRESHOLD_YEARS,
    HALVING_EARLY_PHASE_INTERCEPT,
    HALVING_EARLY_PHASE_SLOPE,
    HALVING_LATE_PHASE_INTERCEPT,
    HALVING_LATE_PHASE_DECAY,
    HALVING_DIMINISHING_PER_INDEX,
    SCARCITY_PREMIUM_CAP,
    AI_DEMAND_PREMIUM_CAP,
    BTC_SCARCITY_THRESHOLD,
    BTC_SCARCITY_STRENGTH,
    BTC_SCARCITY_HIGH_UTIL,
    BTC_SCARCITY_HIGH_UTIL_STRENGTH,
    WEALTH_SHARE_ANCHOR_STRENGTH,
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
    RETURN_BTC_BELOW_BASELINE_PULL_CAP_ANNUAL,
    RETURN_BTC_MEAN_REVERSION_RATIO_THRESHOLD,
    RETURN_BTC_MEAN_REVERSION_CAP,
    RETURN_BTC_MEAN_REVERSION_SLOPE,
    RETURN_MEAN_REVERSION_UTILIZATION_THRESHOLD,
    RETURN_MEAN_REVERSION_UTILIZATION_BLEND,
    RETURN_DEFAULT_GLOBAL_GDP,
    RETURN_WEALTH_TO_GDP_MULTIPLIER,
    RETURN_WEALTH_ANCHOR_MIN_ADOPTION,
    RETURN_WEALTH_ANCHOR_CLAMP_NEG,
    RETURN_WEALTH_ANCHOR_CLAMP_POS,
    RETURN_ADJUSTMENT_FLOOR,
    RETURN_ADJUSTMENT_CAP
} from './constants';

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

/**
 * Halving cycle boost: block rewards halve ~every 4 years; effect diminishes over time.
 */
export function getHalvingCycleBoost(gameYear: number): number {
    let lastHalvingYear = HALVING_YEARS[0];
    let halvingIndex = 0;
    for (let i = 0; i < HALVING_YEARS.length; i++) {
        if (HALVING_YEARS[i] <= gameYear) {
            lastHalvingYear = HALVING_YEARS[i];
            halvingIndex = i;
        } else break;
    }
    const yearsSinceHalving = gameYear - lastHalvingYear;
    if (yearsSinceHalving > HALVING_BOOST_YEARS_CAP) return 0;
    const cyclePhase =
        yearsSinceHalving < HALVING_CYCLE_PHASE_THRESHOLD_YEARS
            ? HALVING_EARLY_PHASE_INTERCEPT + yearsSinceHalving * HALVING_EARLY_PHASE_SLOPE
            : Math.max(0, HALVING_LATE_PHASE_INTERCEPT - yearsSinceHalving * HALVING_LATE_PHASE_DECAY);
    const diminishingFactor = 1 / (1 + halvingIndex * HALVING_DIMINISHING_PER_INDEX);
    return BASE_HALVING_BOOST * Math.max(0, cyclePhase) * diminishingFactor;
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

function computeBtcMeanReversion(macro: MacroState, currentPrice: number, btcPriceRatio: number): number {
    let meanReversion =
        btcPriceRatio > RETURN_BTC_MEAN_REVERSION_RATIO_THRESHOLD
            ? Math.max(
                  RETURN_BTC_MEAN_REVERSION_CAP,
                  RETURN_BTC_MEAN_REVERSION_SLOPE * (btcPriceRatio - RETURN_BTC_MEAN_REVERSION_RATIO_THRESHOLD)
              )
            : 0;
    if (isFiatOrTransitional(macro.monetaryStandard) && btcPriceRatio < 1 && btcPriceRatio > 0) {
        const shortfall = 1 - btcPriceRatio;
        meanReversion += Math.min(RETURN_BTC_BELOW_BASELINE_PULL_CAP_ANNUAL, shortfall * 0.3);
    }
    const supply = macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
    const utilization = maxGameHoldings > 0 ? (macro.companyBtcHoldings ?? 0) / maxGameHoldings : 0;
    const effectiveUtilization = macro.btcUtilizationSmoothedForMeanReversion ?? utilization;
    const utilizationBlend = Math.min(
        1,
        Math.max(
            0,
            (effectiveUtilization - RETURN_MEAN_REVERSION_UTILIZATION_THRESHOLD) *
                RETURN_MEAN_REVERSION_UTILIZATION_BLEND
        )
    );
    return meanReversion * (1 - utilizationBlend);
}

function smoothstep01(t: number, edge0: number, edge1: number): number {
    if (t <= edge0) return 0;
    if (t >= edge1) return 1;
    const x = (t - edge0) / (edge1 - edge0);
    return x * x * (3 - 2 * x);
}

/**
 * Late fiat / transitional: 0–1 weight for extra BTC inflation hedge vs other assets.
 * Rises with cumulativeInflation, bitcoinAdoption, and near-term transition (transitional standard).
 */
export function getLateFiatBitcoinHedgeRegimeWeight(macro: MacroState): number {
    if (!isFiatOrTransitional(macro.monetaryStandard)) return 0;
    const cumW = smoothstep01(macro.cumulativeInflation ?? 0, 0.12, 0.95);
    const adoptW = smoothstep01(macro.bitcoinAdoption, 32, 74);
    const transitionBoost =
        macro.monetaryStandard === 'transitional' ? 1 : smoothstep01(macro.bitcoinAdoption, 52, 68);
    const near = 0.55 + 0.45 * transitionBoost;
    return Math.min(1, cumW * adoptW * near);
}

function computeWealthShareAnchor(macro: MacroState, currentPrice: number, adoptionFactor: number): number {
    if (adoptionFactor <= RETURN_WEALTH_ANCHOR_MIN_ADOPTION) return 0;
    const supply = macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    if (supply <= 0) return 0;
    const btcPrice = macro.assetPrices?.bitcoin ?? 1;
    const globalWealth =
        macro.monetaryStandard === 'bitcoin' && macro.globalGdpBtc != null && btcPrice > 0
            ? macro.globalGdpBtc * btcPrice * RETURN_WEALTH_TO_GDP_MULTIPLIER
            : (macro.globalGdp ?? RETURN_DEFAULT_GLOBAL_GDP) * RETURN_WEALTH_TO_GDP_MULTIPLIER;
    const targetMarketCap = globalWealth * adoptionFactor;
    const targetPrice = targetMarketCap / supply;
    if (targetPrice <= 0) return 0;
    const deviation = (targetPrice - currentPrice) / targetPrice;
    return Math.max(
        RETURN_WEALTH_ANCHOR_CLAMP_NEG,
        Math.min(RETURN_WEALTH_ANCHOR_CLAMP_POS, WEALTH_SHARE_ANCHOR_STRENGTH * deviation)
    );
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
    const btcMeanReversion = computeBtcMeanReversion(macro, currentPrice, btcPriceRatio);
    const wealthShareAnchor = computeWealthShareAnchor(macro, currentPrice, adoptionFactor);
    const supply = macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
    const utilization = maxGameHoldings > 0 ? (macro.companyBtcHoldings ?? 0) / maxGameHoldings : 0;
    const scarcityUtilizationPremium = getBtcScarcityUtilizationPremium(utilization);

    const lateFiatHedgeW = getLateFiatBitcoinHedgeRegimeWeight(macro);
    const inflationHedgePremium =
        lateFiatHedgeW *
        (0.42 * macro.inflationRate + 0.065 * Math.min(1.2, macro.cumulativeInflation ?? 0));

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
