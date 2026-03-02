// Bitcoin expected return and scarcity premium

import type { MacroState } from '$lib/game/types';
import { EXTERNAL_BTC_HOLDING_FRACTION, BTC_AVAILABLE_SUPPLY } from '$lib/game/constants/gameConstants';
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
    const btcRealRate = macro.interestRate - macro.inflationRate;
    const normalizedFear = macro.fearIndex / 100;
    const goldLike =
        normalizedFear * RETURN_FEAR_WEIGHT +
        (1 - macro.fiatConfidence / 100) * RETURN_FIAT_CONFIDENCE_WEIGHT +
        -btcRealRate * RETURN_REAL_RATE_WEIGHT;
    const techLike =
        macro.gdpGrowthRate * RETURN_GDP_WEIGHT +
        (macro.marketSentiment - RETURN_SENTIMENT_NEUTRAL) * RETURN_SENTIMENT_WEIGHT +
        macro.aiProductivityGain * RETURN_AI_PRODUCTIVITY_WEIGHT;
    const goldWeight =
        macro.fearIndex > RETURN_FEAR_RISK_OFF_THRESHOLD || macro.marketSentiment < RETURN_SENTIMENT_RISK_OFF_THRESHOLD
            ? RETURN_GOLD_WEIGHT_RISK_OFF
            : macro.fearIndex < RETURN_FEAR_RISK_ON_THRESHOLD && macro.marketSentiment > RETURN_SENTIMENT_RISK_ON_THRESHOLD
              ? RETURN_GOLD_WEIGHT_RISK_ON
              : RETURN_GOLD_WEIGHT_NEUTRAL;
    const hybrid = goldLike * goldWeight + techLike * (1 - goldWeight);
    const adoptionComponent = adoptionFactor * RETURN_ADOPTION_COMPONENT_COEFF;
    const halvingBoost = getHalvingCycleBoost(gameYear);
    const yearsForScarcity = macro.yearsElapsed + macro.yearsOnBtcStandard;
    const scarcityPremium =
        Math.min(
            SCARCITY_PREMIUM_CAP,
            RETURN_SCARCITY_SQRT_COEFF * Math.sqrt(yearsForScarcity)
        ) * (RETURN_SCARCITY_ADOPTION_BLEND_BASE + adoptionFactor * RETURN_SCARCITY_ADOPTION_BLEND_BASE);
    const adoptionScarcityPremium = adoptionFactor * adoptionFactor * RETURN_ADOPTION_SCARCITY_QUADRATIC;
    const aiDemandPremium = Math.pow(aiWorkforcePct, RETURN_AI_DEMAND_EXPONENT) * AI_DEMAND_PREMIUM_CAP;
    const btcBaseline = macro.initialBitcoinPrice ?? RETURN_BTC_BASELINE_PRICE;
    const btcInflationAdjusted = btcBaseline * (1 + macro.cumulativeInflation);
    const btcPriceRatio = btcInflationAdjusted > 0 ? currentPrice / btcInflationAdjusted : 0;
    let btcMeanReversion =
        btcPriceRatio > RETURN_BTC_MEAN_REVERSION_RATIO_THRESHOLD
            ? Math.max(
                  RETURN_BTC_MEAN_REVERSION_CAP,
                  RETURN_BTC_MEAN_REVERSION_SLOPE * (btcPriceRatio - RETURN_BTC_MEAN_REVERSION_RATIO_THRESHOLD)
              )
            : 0;
    const isFiatOrTransitional =
        macro.monetaryStandard === 'fiat' || macro.monetaryStandard === 'transitional';
    if (isFiatOrTransitional && btcPriceRatio < 1 && btcPriceRatio > 0) {
        const shortfall = 1 - btcPriceRatio;
        btcMeanReversion += Math.min(
            RETURN_BTC_BELOW_BASELINE_PULL_CAP_ANNUAL,
            shortfall * 0.25
        );
    }

    let wealthShareAnchor = 0;
    const btcPrice = macro.assetPrices?.bitcoin ?? 1;
    const globalWealth =
        macro.monetaryStandard === 'bitcoin' && macro.globalGdpBtc != null && btcPrice > 0
            ? macro.globalGdpBtc * btcPrice * RETURN_WEALTH_TO_GDP_MULTIPLIER
            : (macro.globalGdp ?? RETURN_DEFAULT_GLOBAL_GDP) * RETURN_WEALTH_TO_GDP_MULTIPLIER;
    const supply = macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    if (adoptionFactor > RETURN_WEALTH_ANCHOR_MIN_ADOPTION && supply > 0) {
        const targetMarketCap = globalWealth * adoptionFactor;
        const targetPrice = targetMarketCap / supply;
        if (targetPrice > 0) {
            const deviation = (targetPrice - currentPrice) / targetPrice;
            wealthShareAnchor = Math.max(
                RETURN_WEALTH_ANCHOR_CLAMP_NEG,
                Math.min(RETURN_WEALTH_ANCHOR_CLAMP_POS, WEALTH_SHARE_ANCHOR_STRENGTH * deviation)
            );
        }
    }

    const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
    const utilization = maxGameHoldings > 0 ? (macro.companyBtcHoldings ?? 0) / maxGameHoldings : 0;
    const scarcityUtilizationPremium = getBtcScarcityUtilizationPremium(utilization);

    const utilizationBlend = Math.min(
        1,
        Math.max(0, (utilization - RETURN_MEAN_REVERSION_UTILIZATION_THRESHOLD) * RETURN_MEAN_REVERSION_UTILIZATION_BLEND)
    );
    btcMeanReversion *= 1 - utilizationBlend;

    return Math.max(
        RETURN_ADJUSTMENT_FLOOR,
        Math.min(
            RETURN_ADJUSTMENT_CAP,
            hybrid +
                adoptionComponent +
                halvingBoost +
                scarcityPremium +
                adoptionScarcityPremium +
                aiDemandPremium +
                btcMeanReversion +
                wealthShareAnchor +
                scarcityUtilizationPremium
        )
    );
}
