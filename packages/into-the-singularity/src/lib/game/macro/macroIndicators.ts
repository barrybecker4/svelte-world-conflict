// Macro economic indicator update functions

import type { MacroState, GameState } from '../types';
import type { GlobalAIPopulation } from '../types/macro';
import { updateCreditLine } from '$lib/game/market/loans';
import { updateBitcoinAdoption as updateBitcoinAdoptionFromBitcoin, decayBtcCirculatingSupply as decayBtcCirculatingSupplyFromBitcoin } from '$lib/game/market/bitcoin';
import {
    calculateTechBias,
    calculateWealthChangeRate,
    calculateEffectiveQuarterlyGrowthFactor,
    calculateFundamentalSentiment,
    sumFiatConfidenceFromEvents
} from './macroIndicatorsCalculations';

export const updateBitcoinAdoption = updateBitcoinAdoptionFromBitcoin;
export const decayBtcCirculatingSupply = decayBtcCirculatingSupplyFromBitcoin;

/**
 * Calculate the percentage of productive workforce that is AI
 * Returns a value between 0 and 1
 */
export function calculateAIWorkforcePercentage(macro: MacroState): number {
    const aiPop = macro.globalAIPopulation as GlobalAIPopulation;
    const aiTotal = aiPop?.total || 0;

    // Estimate AI productivity equivalent
    // Use aiProductivityGain as a proxy, or calculate based on AI population tiers
    // For simplicity, we'll use a productivity multiplier based on AI population
    // Higher AI population = higher productivity per AI unit
    const aiProductivityMultiplier = Math.min(2.0, 1.0 + (aiTotal / 1_000_000) * 0.1); // Cap at 2x
    const aiProductiveWorkforce = aiTotal * aiProductivityMultiplier;

    // Total productive workforce = human labor force + AI productive workforce
    const totalWorkforce = macro.laborForce + aiProductiveWorkforce;

    if (totalWorkforce === 0) {
        return 0;
    }

    const aiWorkforcePercentage = aiProductiveWorkforce / totalWorkforce;
    return Math.max(0, Math.min(1, aiWorkforcePercentage)); // Clamp between 0 and 1
}

/** Milestones that unlock higher GDP growth rate caps (singularity-era growth) */
const SINGULARITY_GROWTH_MILESTONES = ['proto_agi', 'agi', 'asi', 'energy_free', 'singularity'];

/**
 * Max allowed GDP growth rate (annual). Scales with AI workforce share and key tech milestones
 * so that 10% is normal mid-game and 50-100%+ is possible in the singularity era.
 */
export function getMaxGdpGrowthCap(macro: MacroState): number {
    const baseCap = 0.1; // 10%
    const aiWorkforcePct = calculateAIWorkforcePercentage(macro);
    const capFromAI = aiWorkforcePct * 0.4; // up to 40% when workforce is 100% AI
    const singularityCount = SINGULARITY_GROWTH_MILESTONES.filter(id => macro.achievedMilestones.includes(id)).length;
    const capFromMilestones = singularityCount * 0.12; // up to ~0.6 with all five
    return Math.min(1.0, baseCap + capFromAI + capFromMilestones);
}

/**
 * Max allowed unemployment rate. Scales with AI workforce share so that 50% is the cap
 * early game and up to 95% is possible when AI does most or all jobs (singularity era).
 */
export function getMaxUnemploymentCap(macro: MacroState): number {
    const baseCap = 0.5; // 50% when human workforce dominates
    const aiWorkforcePct = calculateAIWorkforcePercentage(macro);
    const capFromAI = aiWorkforcePct * 0.45; // up to 45% when workforce is 100% AI -> max 95%
    return Math.min(1.0, baseCap + capFromAI);
}

/** Life expectancy when immortality is achieved but people can still die from accidents/unnatural causes */
const LIFE_EXPECTANCY_WITH_IMMORTALITY = 500;
/** Life expectancy when immortality + universal life extension policy (still finite due to accidents) */
const LIFE_EXPECTANCY_UNIVERSAL_EXTENSION = 3000;

/**
 * Effective life expectancy for display. After immortality tech, life expectancy rises dramatically;
 * with life_extension_available_for_all = yes it rises into the thousands. Not infinite (accidents/unnatural causes).
 */
export function getEffectiveLifeExpectancy(macro: MacroState): number {
    const base = macro.lifeExpectancy;
    const hasImmortality = macro.achievedMilestones.includes('immortality');
    const policyDecision = macro.policyDecisions?.get('life_extension_available_for_all');
    const universalExtension = policyDecision?.outcome === 'yes';

    if (hasImmortality && universalExtension) {
        return base + LIFE_EXPECTANCY_UNIVERSAL_EXTENSION;
    }
    if (hasImmortality) {
        return base + LIFE_EXPECTANCY_WITH_IMMORTALITY;
    }
    return base;
}

/**
 * Update effective interest rate based on lagged history
 * Interest rate changes take 12-18 months to fully impact the economy
 */
export function updateEffectiveInterestRate(macro: MacroState): void {
    // Use weighted average of past rates with more weight on 12-18 month old rates
    // Keep last 18 months (540 days) of history
    const maxHistoryDays = 540;

    // Trim history if too long
    if (macro.interestRateHistory.length > maxHistoryDays) {
        macro.interestRateHistory = macro.interestRateHistory.slice(-maxHistoryDays);
    }

    if (macro.interestRateHistory.length === 0) {
        macro.effectiveInterestRate = macro.interestRate;
        return;
    }

    // Calculate weighted average with peak weight at 15 months (450 days)
    let totalWeight = 0;
    let weightedSum = 0;

    for (let i = 0; i < macro.interestRateHistory.length; i++) {
        const daysAgo = macro.interestRateHistory.length - i;
        // Weight peaks at 15 months (450 days), with bell curve shape
        const monthsAgo = daysAgo / 30;
        const distanceFromPeak = Math.abs(monthsAgo - 15);
        // Gaussian-like weight: higher weight for 12-18 month range
        const weight = Math.exp(-Math.pow(distanceFromPeak, 2) / 18); // Sigma ~ 4.2 months
        weightedSum += macro.interestRateHistory[i] * weight;
        totalWeight += weight;
    }

    macro.effectiveInterestRate = totalWeight > 0 ? weightedSum / totalWeight : macro.interestRate;
}

/**
 * Calculate aggregate household wealth from asset prices
 * Wealth is primarily from stocks, bonds, and real estate holdings
 * Used for wealth effect on consumption/GDP
 */
export function calculateAggregateWealth(macro: MacroState): number {
    // Estimate household holdings (simplified model):
    // - Stock holdings: assume 50% of stock market value is held by households
    // - Bond holdings: assume 30% of bond market value is held by households
    // - Real estate: assume 80% of real estate value is owner-occupied
    // - Gold and Bitcoin: assume 20% held by households (rest by institutions)

    const stockWealth = (macro.assetPrices.stockIndex || 0) * 0.5;
    const bondWealth = (macro.assetPrices.bondIndex || 0) * 0.3;
    const realEstateWealth = (macro.assetPrices.realEstate || 0) * 0.8;
    const goldWealth = (macro.assetPrices.gold || 0) * 0.2;
    const bitcoinWealth = (macro.assetPrices.bitcoin || 0) * 0.2;

    // Scale by a base multiplier to get realistic wealth levels
    // (asset prices are indices, not absolute values)
    const wealthMultiplier = 1_000_000; // Scale factor to convert indices to wealth
    return (stockWealth + bondWealth + realEstateWealth + goldWealth + bitcoinWealth) * wealthMultiplier;
}

/**
 * Update GDP growth rate
 * Responds to effectiveInterestRate (lagged effect), unemployment (scaled by human workforce),
 * and wealth effect (asset price changes affecting consumption)
 */
export function updateGDPGrowth(macro: MacroState): void {
    const baseGrowth = 0.025;
    const aiBoost = macro.aiProductivityGain * 0.45;
    const { techBias, minGrowthFloor } = calculateTechBias(macro);
    const maxGrowthCap = getMaxGdpGrowthCap(macro);

    const humanWorkforcePct = 1 - calculateAIWorkforcePercentage(macro);
    const unemploymentPenalty = macro.unemploymentRate * -0.05 * humanWorkforcePct;

    const neutralRate = 0.03;
    const rateImpact = -(macro.effectiveInterestRate - neutralRate) * 0.5;

    const currentWealth = calculateAggregateWealth(macro);
    macro.wealthChangeRate = calculateWealthChangeRate(currentWealth, macro.previousAggregateWealth);
    macro.previousAggregateWealth = currentWealth;
    macro.aggregateWealth = currentWealth;

    const wealthEffect = macro.wealthChangeRate * 0.03;

    macro.gdpGrowthRate = Math.max(
        minGrowthFloor,
        Math.min(maxGrowthCap, baseGrowth + aiBoost + techBias + unemploymentPenalty + rateImpact + wealthEffect)
    );

    const quarterlyFactor = 0.25;
    const growthFactor = calculateEffectiveQuarterlyGrowthFactor(macro);
    const effectiveQuarterlyGrowth = macro.gdpGrowthRate * quarterlyFactor * growthFactor;
    macro.globalGdp = (macro.globalGdp || 100_000_000_000_000) * (1 + effectiveQuarterlyGrowth);
}

/**
 * Update inflation rate
 * Updates monthly with small random changes
 * Includes wage pressure from low unemployment (scaled by human workforce percentage)
 */
export function updateInflation(macro: MacroState): void {
    if (macro.monetaryStandard === 'bitcoin') {
        // Bitcoin: deflation = g/(1+g) where g = GDP growth (fixed supply → prices 1/(1+g); e.g. 100% growth → 50% deflation)
        const g = Math.max(-0.999, macro.gdpGrowthRate);
        macro.btcDeflationRate = g / (1 + g);
        macro.inflationRate = -macro.btcDeflationRate; // Negative = deflation
        return;
    }

    // Fiat and transitional: still denominated in fiat; same drivers (wage pressure, confidence, etc.)
    const baseInflation = 0.03; // 3%
    const growthAdjustment = macro.gdpGrowthRate * 0.2;

    const baseWagePressure = Math.max(0, (0.04 - macro.unemploymentRate) * 0.5);
    const humanWorkforcePct = 1 - calculateAIWorkforcePercentage(macro);
    const wagePressure = baseWagePressure * humanWorkforcePct;
    const wagePressureComponent = wagePressure * 0.3;

    const randomChange = (Math.random() - 0.5) * 0.01;

    if (macro.monetaryStandard === 'fiat') {
        // Fiat: 2-8% inflation; mild impact from low confidence
        const fiatConfidenceImpact = macro.fiatConfidence < 50 ? (50 - Math.max(0, macro.fiatConfidence)) * 0.001 : 0;
        macro.inflationRate = Math.max(
            0.02,
            Math.min(
                0.08,
                baseInflation + growthAdjustment + wagePressureComponent + fiatConfidenceImpact + randomChange
            )
        );
        return;
    }

    // Transitional: fiat breaking down; runaway inflation as confidence collapses (no artificial cap)
    const runawayImpact = (100 - Math.max(0, macro.fiatConfidence)) * 0.004; // e.g. 0 confidence → +40%
    const raw = baseInflation + growthAdjustment + wagePressureComponent + runawayImpact + randomChange;
    macro.inflationRate = Math.max(0.02, Math.min(1.5, raw)); // Floor 2%, cap 150% for sanity
    macro.btcDeflationRate = 0;
}

/**
 * Update interest rates
 * Uses Taylor Rule variant with dual mandate (inflation + unemployment)
 * Unemployment component is scaled by human workforce percentage
 */
export function updateInterestRates(macro: MacroState): void {
    if (macro.monetaryStandard === 'fiat') {
        // Taylor Rule variant: interestRate = inflationRate + 0.5 * (inflationRate - targetInflation) + 0.5 * (unemploymentRate - targetUnemployment) * humanWorkforceWeight + realRateTarget
        const targetInflation = 0.02; // 2% target
        const targetUnemployment = 0.04; // 4% target (NAIRU)
        const realRateTarget = 0.02; // 2% real rate target

        // Calculate human workforce percentage (inverse of AI workforce percentage)
        const aiWorkforcePct = calculateAIWorkforcePercentage(macro);
        const humanWorkforceWeight = 1 - aiWorkforcePct;

        // Inflation component (always relevant)
        const inflationComponent = 0.5 * (macro.inflationRate - targetInflation);

        // Unemployment component (scaled by human workforce)
        const unemploymentComponent = 0.5 * (macro.unemploymentRate - targetUnemployment) * humanWorkforceWeight;

        // Calculate new rate with smoothing to prevent abrupt changes
        const targetRate = macro.inflationRate + inflationComponent + unemploymentComponent + realRateTarget;
        const smoothingFactor = 0.3; // Smooth 30% of the way to target each update
        macro.interestRate = macro.interestRate * (1 - smoothingFactor) + targetRate * smoothingFactor;

        // Clamp to reasonable bounds
        macro.interestRate = Math.max(0, Math.min(0.2, macro.interestRate)); // 0% to 20%
    } else if (macro.monetaryStandard === 'bitcoin') {
        // Under Bitcoin standard, interest rates are 0 (no effective negative rates; little reason to borrow)
        macro.interestRate = 0;
    } else {
        // Transitional: moderate rates
        macro.interestRate = 0.06; // 6%
    }
}

/**
 * Update unemployment rate
 * Enhanced to better reflect GDP growth impact
 * Tracks unemployment history for trend detection
 */
export function updateUnemployment(macro: MacroState, gameState: GameState): void {
    // Unemployment influenced by:
    // - AI adoption (increases unemployment)
    // - Economic growth (decreases unemployment, stronger impact for strong growth)
    // - Base rate

    const baseUnemployment = 0.05; // 5%
    const aiPop = macro.globalAIPopulation as GlobalAIPopulation;
    const aiImpact = ((aiPop?.total || 0) / 1_000_000) * 0.001; // AI displaces jobs

    // Enhanced growth impact: strong GDP growth (> 3%) reduces unemployment more aggressively
    // Weak GDP growth (< 1%) increases unemployment
    let growthImpact = 0;
    if (macro.gdpGrowthRate > 0.03) {
        growthImpact = -macro.gdpGrowthRate * 3; // Strong growth creates many jobs
    } else if (macro.gdpGrowthRate < 0.01) {
        growthImpact = -macro.gdpGrowthRate * 1.5; // Weak growth creates fewer jobs
    } else {
        growthImpact = -macro.gdpGrowthRate * 2; // Normal growth impact
    }

    // Store previous rate before updating
    macro.previousUnemploymentRate = macro.unemploymentRate;

    macro.unemploymentRate = Math.min(
        1,
        Math.max(0.02, Math.min(getMaxUnemploymentCap(macro), baseUnemployment + aiImpact + growthImpact))
    );

    // Track unemployment history (last 6 months = 180 days)
    macro.unemploymentHistory.push(macro.unemploymentRate);
    const maxHistoryDays = 180;
    if (macro.unemploymentHistory.length > maxHistoryDays) {
        macro.unemploymentHistory = macro.unemploymentHistory.slice(-maxHistoryDays);
    }
}

/**
 * Update expectations for inflation and interest rates
 * Calculates forward-looking expectations as moving average of recent trends
 */
export function updateExpectations(macro: MacroState): void {
    // Use recent history to calculate expectations
    // For inflation: moving average of last 3 months of inflation rates
    // For interest rates: moving average of last 3 months of interest rates

    // Simple approach: use current values with trend adjustment
    // In a more sophisticated model, we'd track history arrays

    // Expected inflation: current inflation adjusted by recent trend
    // If inflation is rising, expect it to continue rising (momentum)
    const inflationMomentum = macro.inflationRate > 0.03 ? 0.002 : -0.001;
    macro.expectedInflation = Math.max(0, Math.min(0.15, macro.inflationRate + inflationMomentum));

    // Expected interest rate: current rate adjusted by inflation expectations and unemployment
    // Markets price in future rate changes based on expected inflation and unemployment
    const targetInflation = 0.02;
    const targetUnemployment = 0.04;
    const humanWorkforcePct = 1 - calculateAIWorkforcePercentage(macro);
    const expectedRateAdjustment =
        0.5 * (macro.expectedInflation - targetInflation) +
        0.5 * (macro.unemploymentRate - targetUnemployment) * humanWorkforcePct;
    macro.expectedInterestRate = Math.max(0, Math.min(0.2, macro.interestRate + expectedRateAdjustment));
}

/**
 * Update market sentiment
 * Momentum/persistence allows sentiment to diverge from fundamentals; mean reversion prevents extremes.
 */
export function updateMarketSentiment(macro: MacroState): void {
    const fundamentalSentiment = calculateFundamentalSentiment(macro);
    const momentumWeight = 0.65;
    const fundamentalWeight = 0.3;
    const meanReversionWeight = 0.05;
    const neutralSentiment = 0.5;

    const distanceFromNeutral = Math.abs(macro.marketSentiment - neutralSentiment);
    const meanReversionForce = (neutralSentiment - macro.marketSentiment) * distanceFromNeutral * 2;

    const randomChange = (Math.random() - 0.5) * 0.06;
    const newSentiment =
        macro.marketSentiment * momentumWeight +
        fundamentalSentiment * fundamentalWeight +
        meanReversionForce * meanReversionWeight +
        randomChange;

    macro.marketSentiment = Math.max(0, Math.min(1, newSentiment));
}

/** Daily mean-reversion rate: ~0.2% of gap per day (half-life ~1 year) */
const FEAR_INDEX_MEAN_REVERSION_RATE = 0.002;
/** Baseline fear when no crisis (0-100). */
const FEAR_INDEX_BASELINE = 20;

/**
 * Mean-revert fear index toward baseline over time so post-crisis fear eventually subsides.
 */
export function updateFearIndexMeanReversion(macro: MacroState): void {
    const current = typeof macro.fearIndex === 'number' ? macro.fearIndex : FEAR_INDEX_BASELINE;
    const gap = FEAR_INDEX_BASELINE - current;
    macro.fearIndex = Math.max(0, Math.min(100, current + gap * FEAR_INDEX_MEAN_REVERSION_RATE));
}

/** Daily mean-reversion rate for political stability (~0.2% of gap per day). */
const POLITICAL_STABILITY_MEAN_REVERSION_RATE = 0.002;
/** Baseline stability in 0-1 scale; equivalent to 80 in 0-100. */
const POLITICAL_STABILITY_BASELINE_NORMALIZED = 0.8;

/**
 * Mean-revert political stability toward baseline over time so post-crisis stability recovers.
 * Handles both 0-1 and 0-100 storage conventions.
 */
export function updatePoliticalStabilityMeanReversion(macro: MacroState): void {
    const raw = typeof macro.politicalStability === 'number' ? macro.politicalStability : POLITICAL_STABILITY_BASELINE_NORMALIZED;
    const isZeroToOne = raw <= 1;
    const current = isZeroToOne ? raw : raw / 100;
    const target = POLITICAL_STABILITY_BASELINE_NORMALIZED;
    const gap = target - current;
    const newNormalized = Math.max(0, Math.min(1, current + gap * POLITICAL_STABILITY_MEAN_REVERSION_RATE));
    macro.politicalStability = isZeroToOne ? newNormalized : newNormalized * 100;
}

/**
 * Update fiat confidence
 * Zero under Bitcoin standard. Otherwise roughly inversely correlated with bitcoin adoption
 * (steeper erosion above 50% adoption), with inflation, instability, and event effects.
 */
export function updateFiatConfidence(macro: MacroState, gameState?: GameState): void {
    if (macro.monetaryStandard === 'bitcoin') {
        macro.fiatConfidence = 0;
        return;
    }

    let inverseCorrelation: number;
    if (macro.bitcoinAdoption <= 50) {
        inverseCorrelation = 100 - macro.bitcoinAdoption * 0.4;
    } else {
        inverseCorrelation = 80 - (macro.bitcoinAdoption - 50) * 1.6;
    }

    const randomFluctuation = (Math.random() - 0.5) * 10;
    const inflationImpact =
        macro.monetaryStandard === 'fiat' || macro.monetaryStandard === 'transitional'
            ? (macro.inflationRate - 0.03) * -100
            : 0;

    let baseFiatConfidence = inverseCorrelation + randomFluctuation + inflationImpact;

    if (macro.monetaryStandard === 'fiat' || macro.monetaryStandard === 'transitional') {
        if (macro.unemploymentRate > 0.05) {
            baseFiatConfidence -= (macro.unemploymentRate - 0.05) * 50;
        }
        const fear = typeof macro.fearIndex === 'number' ? macro.fearIndex : 0;
        baseFiatConfidence -= fear * 0.1;
        const stability =
            typeof macro.politicalStability === 'number'
                ? macro.politicalStability > 1
                    ? macro.politicalStability / 100
                    : macro.politicalStability
                : 1;
        baseFiatConfidence -= (1 - stability) * 20;
    }

    if (gameState) {
        baseFiatConfidence += sumFiatConfidenceFromEvents(macro.activeEvents, gameState.currentDate);
    }

    macro.fiatConfidence = Math.max(0, Math.min(100, baseFiatConfidence));
}

/**
 * Check for monetary standard transitions
 */
export function checkMonetaryStandardTransition(macro: MacroState, gameState: GameState): void {
    const oldStandard = macro.monetaryStandard;

    // Full adoption (e.g. 100%) always means bitcoin standard regardless of fiat confidence
    if (macro.bitcoinAdoption >= 99) {
        macro.monetaryStandard = 'bitcoin';
        macro.fiatConfidence = 0;
    } else if (macro.bitcoinAdoption > 60 && macro.fiatConfidence < 40) {
        macro.monetaryStandard = 'bitcoin';
        macro.fiatConfidence = 0;
    } else if (macro.bitcoinAdoption > 30 || macro.fiatConfidence < 60) {
        macro.monetaryStandard = 'transitional';
    } else {
        macro.monetaryStandard = 'fiat';
    }

    // Reset years on BTC standard if transitioning to it
    if (oldStandard !== 'bitcoin' && macro.monetaryStandard === 'bitcoin') {
        macro.yearsOnBtcStandard = 0;
    }

    // Update credit lines for all companies when standard changes
    if (oldStandard !== macro.monetaryStandard) {
        for (const company of gameState.companies.values()) {
            if (company.status === 'active') {
                updateCreditLine(company, macro);
            }
        }
    }
}
