import type { MacroState } from '$lib/game/types';

export interface MacroRegimeReadout {
    label: string;
    hint?: string;
}

export interface MacroRegimeReadoutsOptions {
    /** From `gameState.config.inflationVolatilityMultiplier`; default baseline is 1. */
    inflationVolatilityMultiplier?: number;
}

/** Shown when smoothed readouts are empty so the row does not jump away. */
export const REGIME_NONE_READOUT: MacroRegimeReadout = {
    label: 'None',
    hint: 'No highlighted macro regime; indicators are near typical ranges. See World for full time series and Markets for assets.'
};

/** Last N policy-rate samples for trend (see regimeReadouts.test.ts for expected behavior). */
const INTEREST_HISTORY_WINDOW = 6;

/** Raw trend: minimum rise over the window (fraction, e.g. 0.002 = 0.2 pp). */
const POLICY_RATE_TIGHTENING_DELTA = 0.002;

/** Raw trend: minimum fall for easing. */
const POLICY_RATE_EASING_DELTA = -0.002;

/** Hysteresis: enter tightening / easing when |delta| exceeds this (wider than raw). */
const POLICY_TREND_ENTER_DELTA = 0.0035;

/** Hysteresis: exit tightening / easing when |delta| drops below this. */
const POLICY_TREND_EXIT_DELTA = 0.0008;

/** Nominal policy rate (fraction) considered elevated for "High policy rate". */
const HIGH_POLICY_RATE = 0.1;

/** Hysteresis: enter high-rate label at this level. */
const HIGH_POLICY_RATE_ENTER = 0.102;

/** Hysteresis: exit high-rate label below this level. */
const HIGH_POLICY_RATE_EXIT = 0.086;

const INFLATION_STRESS_THRESHOLD = 0.12;

/** Hysteresis: exit inflation stress when headline falls below this. */
const INFLATION_STRESS_EXIT = 0.095;

/** Cumulative inflation multiple from baseline; above this with cooled headline inflation → post-hyper readout. */
const POST_HYPER_CUMULATIVE_INFLATION = 1.5;

/** Headline inflation below this (and high cumulative) triggers post-hyper readout. */
const POST_HYPER_MAX_INFLATION = 0.08;

/** Hysteresis: exit post-hyper when cumulative falls below this multiple or headline too hot. */
const POST_HYPER_CUMULATIVE_EXIT = 1.35;

const POST_HYPER_INFLATION_EXIT = 0.1;

const FIAT_CONFIDENCE_CRISIS_ENTER = 35;

const FIAT_CONFIDENCE_CRISIS_EXIT = 42;

const BTC_DEFLATION_SIGNIFICANT = 0.01;

const BTC_DEFLATION_NEGLIGIBLE = 0.003;

/** Hysteresis: exit "Bitcoin deflation" below this (fraction). */
const BTC_DEFLATION_EXIT = 0.006;

/** Hysteresis: enter "Bitcoin deflation" above this. */
const BTC_DEFLATION_ENTER = 0.012;

/** Hysteresis: exit "Stable ₿ prices" above this (leave stable band upward). */
const BTC_STABLE_EXIT_HIGH = 0.006;

/** Hysteresis: enter "Stable ₿ prices" at or below this. */
const BTC_STABLE_ENTER = 0.0025;

const MARKET_STRESS_ELEVATED = 0.35;

const MARKET_STRESS_EXIT = 0.24;

const SCENARIO_INFLATION_VOL_HIGH = 1.5;

const SCENARIO_INFLATION_VOL_EXIT = 1.38;

export type RegimeHysteresisPolicyMode = null | 'tightening' | 'easing' | 'high';

export type RegimeHysteresisBtcBand = null | 'deflation' | 'stable' | 'standard';

/**
 * Mutable latch state for getMacroRegimeReadoutsStable. Persist one instance per UI surface
 * and pass it back in on each macro tick.
 */
export interface RegimeHysteresisMemory {
    inflationStress: boolean;
    postHyper: boolean;
    fiatCrisis: boolean;
    policyMode: RegimeHysteresisPolicyMode;
    creditStress: boolean;
    scenarioVol: boolean;
    volatileGold: boolean;
    assetShift: boolean;
    btcBand: RegimeHysteresisBtcBand;
}

export function createRegimeHysteresisMemory(): RegimeHysteresisMemory {
    return {
        inflationStress: false,
        postHyper: false,
        fiatCrisis: false,
        policyMode: null,
        creditStress: false,
        scenarioVol: false,
        volatileGold: false,
        assetShift: false,
        btcBand: null
    };
}

function isFiatOrTransitional(macro: MacroState): boolean {
    return macro.monetaryStandard === 'fiat' || macro.monetaryStandard === 'transitional';
}

function interestRateDelta(macro: MacroState): number {
    const h = macro.interestRateHistory ?? [];
    if (h.length < 2) return 0;
    const recent = h.length >= INTEREST_HISTORY_WINDOW ? h.slice(-INTEREST_HISTORY_WINDOW) : h;
    const first = recent[0]!;
    const last = recent[recent.length - 1]!;
    return last - first;
}

function interestRateTrendRaw(macro: MacroState): 'up' | 'down' | 'flat' {
    const delta = interestRateDelta(macro);
    if (delta >= POLICY_RATE_TIGHTENING_DELTA) return 'up';
    if (delta <= POLICY_RATE_EASING_DELTA) return 'down';
    return 'flat';
}

function hasActiveStructuralShifts(macro: MacroState): boolean {
    const shifts = macro.structuralRegimeShifts;
    if (shifts == null) return false;
    return Object.values(shifts).some(s => (s.remainingYears ?? 0) > 0);
}

function stepPolicyMode(prev: RegimeHysteresisPolicyMode, macro: MacroState): RegimeHysteresisPolicyMode {
    if (!isFiatOrTransitional(macro)) return null;
    const d = interestRateDelta(macro);
    let mode: RegimeHysteresisPolicyMode = prev;

    if (mode === 'tightening') {
        if (d < POLICY_TREND_EXIT_DELTA) mode = null;
    } else if (mode === 'easing') {
        if (d > -POLICY_TREND_EXIT_DELTA) mode = null;
    } else if (mode === 'high') {
        if (macro.interestRate < HIGH_POLICY_RATE_EXIT) mode = null;
    }

    if (mode === null) {
        if (d >= POLICY_TREND_ENTER_DELTA) mode = 'tightening';
        else if (d <= -POLICY_TREND_ENTER_DELTA) mode = 'easing';
        else if (macro.interestRate >= HIGH_POLICY_RATE_ENTER) mode = 'high';
    } else if (mode === 'high' && (d >= POLICY_TREND_ENTER_DELTA || d <= -POLICY_TREND_ENTER_DELTA)) {
        mode = d >= POLICY_TREND_ENTER_DELTA ? 'tightening' : 'easing';
    }

    return mode;
}

function stepBtcBand(prev: RegimeHysteresisBtcBand, macro: MacroState): RegimeHysteresisBtcBand {
    if (macro.monetaryStandard !== 'bitcoin') return null;
    const bd = macro.btcDeflationRate;
    let band: RegimeHysteresisBtcBand = prev ?? 'standard';

    if (band === 'deflation') {
        if (bd < BTC_DEFLATION_EXIT) band = bd <= BTC_STABLE_ENTER ? 'stable' : 'standard';
    } else if (band === 'stable') {
        if (bd > BTC_STABLE_EXIT_HIGH) band = bd > BTC_DEFLATION_ENTER ? 'deflation' : 'standard';
    } else {
        if (bd > BTC_DEFLATION_ENTER) band = 'deflation';
        else if (bd <= BTC_STABLE_ENTER) band = 'stable';
        else band = 'standard';
    }
    return band;
}

function readoutForBtcBand(band: RegimeHysteresisBtcBand): MacroRegimeReadout | null {
    if (band === 'deflation') {
        return {
            label: 'Bitcoin deflation',
            hint: `Derived from BTC deflation rate and monetary standard. See World: Inflation Rate chart (deflation in %).`
        };
    }
    if (band === 'stable') {
        return {
            label: 'Stable ₿ prices',
            hint: 'Little nominal BTC price-level drift versus output. Compare World: Real output growth and Global GDP (₿).'
        };
    }
    if (band === 'standard') {
        return {
            label: 'Bitcoin standard',
            hint: 'Hard-money regime: policy rate is zero; see World macro charts and Markets for asset prices.'
        };
    }
    return null;
}

function pickPrimaryFromMemory(macro: MacroState, mem: RegimeHysteresisMemory): MacroRegimeReadout | null {
    if (macro.monetaryStandard === 'bitcoin') {
        return readoutForBtcBand(mem.btcBand);
    }
    if (mem.fiatCrisis && macro.monetaryStandard === 'transitional') {
        return {
            label: 'Fiat confidence crisis',
            hint: 'Low fiat confidence in a mixed regime. See World: Fiat Confidence and Bitcoin Adoption charts.'
        };
    }
    if (isFiatOrTransitional(macro) && mem.inflationStress) {
        return {
            label: 'Inflation stress',
            hint: 'Elevated headline inflation. See World: Inflation Rate (%) chart.'
        };
    }
    if (isFiatOrTransitional(macro) && mem.postHyper) {
        return {
            label: 'Post-hyperinflation',
            hint: 'Large cumulative debasement with cooler headline inflation. See World: Inflation Rate and Global GDP charts.'
        };
    }
    return null;
}

function pickPolicyFromMemory(macro: MacroState, mem: RegimeHysteresisMemory): MacroRegimeReadout | null {
    if (!isFiatOrTransitional(macro)) return null;
    const mode = mem.policyMode;
    if (mode === 'tightening') {
        return {
            label: 'Fed tightening',
            hint: 'Policy rate rising over recent samples. See World: Interest Rate (%) chart.'
        };
    }
    if (mode === 'easing') {
        return {
            label: 'Policy easing',
            hint: 'Policy rate falling over recent samples. See World: Interest Rate (%) chart.'
        };
    }
    if (mode === 'high') {
        return {
            label: 'High policy rate',
            hint: 'Elevated nominal rate with a flat recent path. See World: Interest Rate (%) chart.'
        };
    }
    return null;
}

function pickVolatilityFromMemory(
    macro: MacroState,
    options: MacroRegimeReadoutsOptions | undefined,
    mem: RegimeHysteresisMemory
): MacroRegimeReadout[] {
    const out: MacroRegimeReadout[] = [];

    if (mem.scenarioVol) {
        const mult = options?.inflationVolatilityMultiplier ?? SCENARIO_INFLATION_VOL_HIGH;
        out.push({
            label: 'Inflation volatility (scenario)',
            hint: `Host scenario scales inflation-target noise (×${mult.toFixed(2)}). See World: Inflation Rate (%) chart.`
        });
    }

    if (mem.assetShift) {
        out.push({
            label: 'Asset regime shift',
            hint: 'Structural multipliers are active for one or more assets. Watch Markets price charts and World indicators.'
        });
    }

    if (mem.creditStress) {
        out.push({
            label: 'Credit stress',
            hint: 'Correlation breakdown / market stress from fear and inflation. See World: Market Sentiment; Markets panel for risk-off.'
        });
    }

    if (mem.volatileGold) {
        out.push({
            label: 'Volatile gold',
            hint: 'Gold in a volatility cluster (higher day-to-day variance). See Markets: gold series.'
        });
    }

    return out;
}

function stepHysteresisMemory(
    macro: MacroState,
    options: MacroRegimeReadoutsOptions | undefined,
    prev: RegimeHysteresisMemory
): RegimeHysteresisMemory {
    const next: RegimeHysteresisMemory = { ...prev };

    if (macro.monetaryStandard === 'bitcoin') {
        next.btcBand = stepBtcBand(prev.btcBand, macro);
    } else {
        next.btcBand = null;
    }

    if (macro.monetaryStandard === 'transitional') {
        next.fiatCrisis = prev.fiatCrisis
            ? macro.fiatConfidence < FIAT_CONFIDENCE_CRISIS_EXIT
            : macro.fiatConfidence < FIAT_CONFIDENCE_CRISIS_ENTER;
    } else {
        next.fiatCrisis = false;
    }

    if (isFiatOrTransitional(macro)) {
        next.inflationStress = prev.inflationStress
            ? macro.inflationRate >= INFLATION_STRESS_EXIT
            : macro.inflationRate >= INFLATION_STRESS_THRESHOLD;
    } else {
        next.inflationStress = false;
    }

    if (isFiatOrTransitional(macro)) {
        next.postHyper = prev.postHyper
            ? !(
                  macro.cumulativeInflation < POST_HYPER_CUMULATIVE_EXIT ||
                  macro.inflationRate >= POST_HYPER_INFLATION_EXIT
              )
            : macro.cumulativeInflation >= POST_HYPER_CUMULATIVE_INFLATION &&
              macro.inflationRate < POST_HYPER_MAX_INFLATION;
    } else {
        next.postHyper = false;
    }

    next.policyMode = stepPolicyMode(prev.policyMode, macro);

    const mult = options?.inflationVolatilityMultiplier;
    if (mult != null) {
        next.scenarioVol = prev.scenarioVol ? mult >= SCENARIO_INFLATION_VOL_EXIT : mult >= SCENARIO_INFLATION_VOL_HIGH;
    } else {
        next.scenarioVol = false;
    }

    next.assetShift = hasActiveStructuralShifts(macro);

    next.creditStress = prev.creditStress
        ? macro.marketStress >= MARKET_STRESS_EXIT
        : macro.marketStress >= MARKET_STRESS_ELEVATED;

    const goldRem = (macro.goldVolatilityClusterRemaining ?? 0) > 0;
    next.volatileGold = prev.volatileGold ? goldRem : (macro.goldVolatilityClusterRemaining ?? 0) >= 2;

    return next;
}

function assembleReadouts(
    macro: MacroState,
    options: MacroRegimeReadoutsOptions | undefined,
    mem: RegimeHysteresisMemory
): MacroRegimeReadout[] {
    const results: MacroRegimeReadout[] = [];
    const labels = new Set<string>();

    const primary = pickPrimaryFromMemory(macro, mem);
    if (primary) {
        results.push(primary);
        labels.add(primary.label);
    }

    const policy = pickPolicyFromMemory(macro, mem);
    if (policy && !labels.has(policy.label)) {
        results.push(policy);
        labels.add(policy.label);
    }

    for (const v of pickVolatilityFromMemory(macro, options, mem)) {
        if (results.length >= 4) break;
        if (!labels.has(v.label)) {
            results.push(v);
            labels.add(v.label);
        }
    }

    return results;
}

/**
 * One step of regime readouts with hysteresis. Updates `memory` from `macro` then returns readouts.
 * Call once per tick from UI (or tests) with the same memory object semantics: pass previous memory in, use returned memory next time.
 */
export function getMacroRegimeReadoutsStable(
    macro: MacroState,
    options: MacroRegimeReadoutsOptions | undefined,
    memory: RegimeHysteresisMemory
): { readouts: MacroRegimeReadout[]; memory: RegimeHysteresisMemory } {
    const nextMemory = stepHysteresisMemory(macro, options, memory);
    return {
        readouts: assembleReadouts(macro, options, nextMemory),
        memory: nextMemory
    };
}

function pickPrimary(macro: MacroState): MacroRegimeReadout | null {
    if (macro.monetaryStandard === 'bitcoin') {
        if (macro.btcDeflationRate > BTC_DEFLATION_SIGNIFICANT) {
            return {
                label: 'Bitcoin deflation',
                hint: `Derived from BTC deflation rate and monetary standard. See World: Inflation Rate chart (deflation in %).`
            };
        }
        if (macro.btcDeflationRate <= BTC_DEFLATION_NEGLIGIBLE) {
            return {
                label: 'Stable ₿ prices',
                hint: 'Little nominal BTC price-level drift versus output. Compare World: Real output growth and Global GDP (₿).'
            };
        }
        return {
            label: 'Bitcoin standard',
            hint: 'Hard-money regime: policy rate is zero; see World macro charts and Markets for asset prices.'
        };
    }

    if (macro.monetaryStandard === 'transitional' && macro.fiatConfidence < FIAT_CONFIDENCE_CRISIS_ENTER) {
        return {
            label: 'Fiat confidence crisis',
            hint: 'Low fiat confidence in a mixed regime. See World: Fiat Confidence and Bitcoin Adoption charts.'
        };
    }

    if (isFiatOrTransitional(macro) && macro.inflationRate >= INFLATION_STRESS_THRESHOLD) {
        return {
            label: 'Inflation stress',
            hint: 'Elevated headline inflation. See World: Inflation Rate (%) chart.'
        };
    }

    if (
        isFiatOrTransitional(macro) &&
        macro.cumulativeInflation >= POST_HYPER_CUMULATIVE_INFLATION &&
        macro.inflationRate < POST_HYPER_MAX_INFLATION
    ) {
        return {
            label: 'Post-hyperinflation',
            hint: 'Large cumulative debasement with cooler headline inflation. See World: Inflation Rate and Global GDP charts.'
        };
    }

    return null;
}

function pickPolicy(macro: MacroState): MacroRegimeReadout | null {
    if (!isFiatOrTransitional(macro)) return null;

    const trend = interestRateTrendRaw(macro);
    if (trend === 'up') {
        return {
            label: 'Fed tightening',
            hint: 'Policy rate rising over recent samples. See World: Interest Rate (%) chart.'
        };
    }
    if (trend === 'down') {
        return {
            label: 'Policy easing',
            hint: 'Policy rate falling over recent samples. See World: Interest Rate (%) chart.'
        };
    }
    if (macro.interestRate >= HIGH_POLICY_RATE) {
        return {
            label: 'High policy rate',
            hint: 'Elevated nominal rate with a flat recent path. See World: Interest Rate (%) chart.'
        };
    }
    return null;
}

function pickVolatilityAndStress(
    macro: MacroState,
    options: MacroRegimeReadoutsOptions | undefined
): MacroRegimeReadout[] {
    const out: MacroRegimeReadout[] = [];

    const mult = options?.inflationVolatilityMultiplier;
    if (mult != null && mult >= SCENARIO_INFLATION_VOL_HIGH) {
        out.push({
            label: 'Inflation volatility (scenario)',
            hint: `Host scenario scales inflation-target noise (×${mult.toFixed(2)}). See World: Inflation Rate (%) chart.`
        });
    }

    if (hasActiveStructuralShifts(macro)) {
        out.push({
            label: 'Asset regime shift',
            hint: 'Structural multipliers are active for one or more assets. Watch Markets price charts and World indicators.'
        });
    }

    if (macro.marketStress >= MARKET_STRESS_ELEVATED) {
        out.push({
            label: 'Credit stress',
            hint: 'Correlation breakdown / market stress from fear and inflation. See World: Market Sentiment; Markets panel for risk-off.'
        });
    }

    if ((macro.goldVolatilityClusterRemaining ?? 0) > 0) {
        out.push({
            label: 'Volatile gold',
            hint: 'Gold in a volatility cluster (higher day-to-day variance). See Markets: gold series.'
        });
    }

    return out;
}

/**
 * Derive regime labels from macro with **no** hysteresis (instant thresholds).
 * Prefer `getMacroRegimeReadoutsStable` from UI; this remains for tests and diagnostics.
 */
export function getMacroRegimeReadouts(
    macro: MacroState,
    options?: MacroRegimeReadoutsOptions
): MacroRegimeReadout[] {
    const results: MacroRegimeReadout[] = [];
    const labels = new Set<string>();

    const primary = pickPrimary(macro);
    if (primary) {
        results.push(primary);
        labels.add(primary.label);
    }

    const policy = pickPolicy(macro);
    if (policy && !labels.has(policy.label)) {
        results.push(policy);
        labels.add(policy.label);
    }

    for (const v of pickVolatilityAndStress(macro, options)) {
        if (results.length >= 4) break;
        if (!labels.has(v.label)) {
            results.push(v);
            labels.add(v.label);
        }
    }

    return results;
}
