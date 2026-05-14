import type { GameState, MacroState } from '../../types';
import { adjustmentStep } from '../dynamics/odeHelpers';
import { calculateAIWorkforcePercentage } from './caps';

/** Speed of adjustment toward target inflation per month (d pi/dt = lambda * (pi* - pi)) */
const INFLATION_ADJUSTMENT_LAMBDA = 0.15;

/**
 * Slow Bitcoin path: confidence collapse feeds CPI,
 * but transitional stress should resemble “bad developed-market” prints (~15–22% spikes),
 * not perpetual EM-style runaway unless an event fires.
 */
const TRANSITIONAL_CONFIDENCE_RUNAWAY_IMPACT_CAP = 0.1;

/** At fiatConfidence 0: +10 percentage points additive (fraction 0.10)
 *  before GDP/wage stacking; still below old (100-conf)*0.004 tail.
 */
const TRANSITIONAL_CONFIDENCE_RUNAWAY_COEF = 0.001;

/** Soft cap on blended transitional target (fraction). Aligns with stress band before Bitcoin standard hard-anchors. */
const TRANSITIONAL_PI_TARGET_CAP = 0.22;

/** Non-crisis realized transitional CPI ceiling (fraction). Slight headroom over target cap for monthly adjustment overshoot. */
const TRANSITIONAL_INFLATION_RATE_ABSOLUTE_MAX = 0.26;

/** Up to −5 percentage points from target at full adoption (fiat stress partially discounted as BTC landing is priced in). */
const TRANSITIONAL_BITCOIN_ADOPTION_RELIEF_MAX = 0.05;

function applyBitcoinDeflation(macro: MacroState): void {
    const g = Math.max(-0.999, macro.gdpGrowthRate);
    macro.btcDeflationRate = g / (1 + g);
    macro.inflationRate = -macro.btcDeflationRate;
}

function computeWagePressureComponent(macro: MacroState): number {
    const baseWagePressure = Math.max(0, (0.04 - macro.unemploymentRate) * 0.5);
    const humanWorkforcePercentage = 1 - calculateAIWorkforcePercentage(macro);
    const wagePressure = baseWagePressure * humanWorkforcePercentage;
    return wagePressure * 0.3;
}

function computeSharedPiTargetBase(macro: MacroState, inflationVolatilityMultiplier: number): number {
    return (
        0.03 +
        macro.gdpGrowthRate * 0.2 +
        computeWagePressureComponent(macro) +
        (Math.random() - 0.5) * 0.01 * inflationVolatilityMultiplier
    );
}

function computeFiatPiTarget(macro: MacroState, inflationVolatilityMultiplier: number): number {
    const confidence = macro.fiatConfidence;
    const fiatConfidenceImpact = confidence < 50 ? (50 - Math.max(0, confidence)) * 0.001 : 0;
    return computeSharedPiTargetBase(macro, inflationVolatilityMultiplier) + fiatConfidenceImpact;
}

function applyFiatInflation(macro: MacroState, inflationVolatilityMultiplier: number): void {
    const piTarget = computeFiatPiTarget(macro, inflationVolatilityMultiplier);
    const current = macro.inflationRate ?? 0.03;
    if (hasHighInflationEventActive(macro)) {
        macro.inflationRate = Math.max(0.02, Math.min(0.08, current));
        return;
    }
    if (current > 0.1) {
        macro.inflationRate = Math.max(0.02, Math.min(0.08, piTarget));
        return;
    }
    const next = adjustmentStep(current, piTarget, INFLATION_ADJUSTMENT_LAMBDA, 1);
    macro.inflationRate = Math.max(0.02, Math.min(0.08, next));
}

function hasHighInflationEventActive(macro: MacroState): boolean {
    const ids = new Set(macro.activeEvents?.map(e => e.id) ?? []);
    return ids.has('inflation_spike') || ids.has('hyperinflation');
}

function transitionalGdpInflationContribution(gdpGrowthRate: number): number {
    const g = Math.max(0, gdpGrowthRate);
    // Tame OECD-style overheating dominates; mega-growth regimes add only incremental CPI pressure (fractional terms vs prior `gdp * 0.2` shared blend).
    if (g <= 0.08) return g * 0.09;
    return 0.08 * 0.09 + (g - 0.08) * 0.02;
}

function transitionalBitcoinAdoptionRelief(macro: MacroState): number {
    const adoption = macro.bitcoinAdoption ?? 0;
    const t = Math.max(0, Math.min(1, adoption / 100));
    return t * TRANSITIONAL_BITCOIN_ADOPTION_RELIEF_MAX;
}

function isBtcHybridFiscalAnchor(macro: MacroState): boolean {
    return macro.btcGradualRegime === 'hybrid_permanent' && macro.monetaryStandard === 'transitional';
}

function computeTransitionalPiTarget(macro: MacroState, inflationVolatilityMultiplier: number): number {
    const confidence = Math.max(0, Math.min(100, macro.fiatConfidence ?? 0));
    const runawayImpact = Math.min(
        TRANSITIONAL_CONFIDENCE_RUNAWAY_IMPACT_CAP,
        (100 - confidence) * TRANSITIONAL_CONFIDENCE_RUNAWAY_COEF
    );
    const runawayScaled = isBtcHybridFiscalAnchor(macro) ? runawayImpact * 0.68 : runawayImpact;
    const gdpContribution = transitionalGdpInflationContribution(macro.gdpGrowthRate);
    const wagePressure = computeWagePressureComponent(macro);
    const noise = (Math.random() - 0.5) * 0.01 * inflationVolatilityMultiplier;
    const relief = transitionalBitcoinAdoptionRelief(macro);
    const piCap = isBtcHybridFiscalAnchor(macro) ? 0.19 : TRANSITIONAL_PI_TARGET_CAP;
    const raw = 0.03 + gdpContribution + wagePressure + noise + runawayScaled - relief;
    return Math.max(0.02, Math.min(piCap, raw));
}

function applyTransitionalInflation(macro: MacroState, inflationVolatilityMultiplier: number): void {
    const piTarget = computeTransitionalPiTarget(macro, inflationVolatilityMultiplier);
    const current = macro.inflationRate ?? 0.03;
    if (hasHighInflationEventActive(macro)) {
        macro.inflationRate = Math.max(0.02, Math.min(1.5, current));
        macro.btcDeflationRate = 0;
        return;
    }
    if (current > 0.1) {
        const absMax = isBtcHybridFiscalAnchor(macro) ? 0.23 : TRANSITIONAL_INFLATION_RATE_ABSOLUTE_MAX;
        macro.inflationRate = Math.max(0.02, Math.min(absMax, piTarget));
        macro.btcDeflationRate = 0;
        return;
    }
    const next = adjustmentStep(current, piTarget, INFLATION_ADJUSTMENT_LAMBDA, 1);
    const absMax = isBtcHybridFiscalAnchor(macro) ? 0.23 : TRANSITIONAL_INFLATION_RATE_ABSOLUTE_MAX;
    macro.inflationRate = Math.max(0.02, Math.min(absMax, next));
    macro.btcDeflationRate = 0;
}

export function updateInflation(macro: MacroState, gameState: GameState): void {
    const standard = macro.monetaryStandard;
    if (standard === 'bitcoin') {
        applyBitcoinDeflation(macro);
        return;
    }
    const vol = gameState.config.inflationVolatilityMultiplier;
    if (standard === 'fiat') {
        applyFiatInflation(macro, vol);
        return;
    }
    applyTransitionalInflation(macro, vol);
}
