import type { BtcTransitionPath, MacroState } from '#lib/game/types.js';

/** Crisis path: coercive conversion after this many months (≥ 1 year). */
export const BTC_CRISIS_MONTHS_BEFORE_STANDARD = 12;

export const BTC_TRANSITION_STRATEGIC_COMMITMENT_ID = 'btc_transition_strategic_commitment';
export const BTC_TRANSITION_HYBRID_DUAL_ANCHOR_ID = 'btc_transition_hybrid_dual_anchor';
export const BTC_TRANSITION_DUAL_LEGAL_TENDER_ID = 'btc_transition_dual_legal_tender';
export const BTC_TRANSITION_DOLLAR_SUNSET_ID = 'btc_transition_dollar_sunset';
export const BTC_TRANSITION_FINAL_APPROACH_ID = 'btc_transition_final_approach';

export const BTC_TRANSITION_CLOCK_STARTER_IDS = [
    'bitcoin_standard_approaching',
    BTC_TRANSITION_STRATEGIC_COMMITMENT_ID,
    BTC_TRANSITION_HYBRID_DUAL_ANCHOR_ID
] as const;

const CRISIS_FIAT_CONFIDENCE = 6;
const CRISIS_CUMULATIVE_INFLATION = 4.0;
const CRISIS_CUMULATIVE_INFLATION_FIAT_CAP = 20;
const CRISIS_EXTREME_CUMULATIVE_INFLATION = 6.0;
const CRISIS_DEBT_TO_GDP = 2.25;
const CRISIS_DEBT_FIAT_CAP = 30;
const CRISIS_INFLATION_RATE = 0.6;
const CRISIS_INFLATION_RATE_FIAT_CAP = 28;
const SOVEREIGN_DEBT_CRISIS_FIAT_CAP = 30;

export const BTC_TRANSITION_REASON_IDS = [
    'sovereign_debt_crisis_low_confidence',
    'fiat_confidence_collapse',
    'extreme_cumulative_inflation',
    'debt_overhang_with_weak_fiat',
    'inflation_spike_with_weak_fiat'
] as const;

export type BtcTransitionReasonId = (typeof BTC_TRANSITION_REASON_IDS)[number];

export type BitcoinTransitionPathDecision = {
    path: BtcTransitionPath;
    triggeredReasons: BtcTransitionReasonId[];
};

/**
 * Crisis path: sharp loss of confidence, debt stress, or inflation shock.
 * Default when `wouldTransitionToBitcoin` is true is gradual.
 */
export function getBitcoinTransitionPath(macro: MacroState): BtcTransitionPath {
    return getBitcoinTransitionPathDecision(macro).path;
}

export function getBitcoinTransitionPathDecision(macro: MacroState): BitcoinTransitionPathDecision {
    const triggeredReasons: BtcTransitionReasonId[] = [];
    const occurred = new Set(macro.occurredEventIds ?? []);
    if (occurred.has('sovereign_debt_crisis') && macro.fiatConfidence < SOVEREIGN_DEBT_CRISIS_FIAT_CAP) {
        triggeredReasons.push('sovereign_debt_crisis_low_confidence');
    }
    if (macro.fiatConfidence < CRISIS_FIAT_CONFIDENCE) {
        triggeredReasons.push('fiat_confidence_collapse');
    }
    if (
        macro.cumulativeInflation >= CRISIS_EXTREME_CUMULATIVE_INFLATION ||
        (macro.cumulativeInflation >= CRISIS_CUMULATIVE_INFLATION &&
            macro.fiatConfidence < CRISIS_CUMULATIVE_INFLATION_FIAT_CAP)
    ) {
        triggeredReasons.push('extreme_cumulative_inflation');
    }
    if ((macro.debtToGdp ?? 0) > CRISIS_DEBT_TO_GDP && macro.fiatConfidence < CRISIS_DEBT_FIAT_CAP) {
        triggeredReasons.push('debt_overhang_with_weak_fiat');
    }
    if ((macro.inflationRate ?? 0) >= CRISIS_INFLATION_RATE && macro.fiatConfidence < CRISIS_INFLATION_RATE_FIAT_CAP) {
        triggeredReasons.push('inflation_spike_with_weak_fiat');
    }
    return {
        path: triggeredReasons.length > 0 ? 'crisis' : 'gradual',
        triggeredReasons
    };
}

export function hasBitcoinTransitionClockStarted(macro: Pick<MacroState, 'occurredEventIds'>): boolean {
    const occurred = macro.occurredEventIds ?? [];
    return BTC_TRANSITION_CLOCK_STARTER_IDS.some(id => occurred.includes(id));
}

/**
 * Four segment lengths in years (M0→M1, M1→M2, M2→M3, M3→BS). Each ≥ 1; sum in [5, 10].
 */
export function sampleGradualTransitionSegmentYears(rng: () => number): [number, number, number, number] {
    const totalYears = Math.floor(rng() * 6) + 5;
    const segments: [number, number, number, number] = [1, 1, 1, 1];
    let remainder = totalYears - 4;
    while (remainder > 0) {
        const i = Math.floor(rng() * 4);
        segments[i] += 1;
        remainder -= 1;
    }
    return segments;
}
