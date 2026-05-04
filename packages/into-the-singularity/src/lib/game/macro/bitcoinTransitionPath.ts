import type { BtcTransitionPath, MacroState } from '$lib/game/types';

/** Crisis path: coercive conversion after this many months (≥ 1 year). */
export const BTC_CRISIS_MONTHS_BEFORE_STANDARD = 12;

export const BTC_TRANSITION_STRATEGIC_COMMITMENT_ID = 'btc_transition_strategic_commitment';
export const BTC_TRANSITION_DUAL_LEGAL_TENDER_ID = 'btc_transition_dual_legal_tender';
export const BTC_TRANSITION_DOLLAR_SUNSET_ID = 'btc_transition_dollar_sunset';
export const BTC_TRANSITION_FINAL_APPROACH_ID = 'btc_transition_final_approach';

export const BTC_TRANSITION_CLOCK_STARTER_IDS = [
    'bitcoin_standard_approaching',
    BTC_TRANSITION_STRATEGIC_COMMITMENT_ID
] as const;

const CRISIS_FIAT_CONFIDENCE = 19;
const CRISIS_CUMULATIVE_INFLATION = 2.6;
const CRISIS_DEBT_TO_GDP = 2.25;
const CRISIS_DEBT_FIAT_CAP = 40;
const CRISIS_INFLATION_RATE = 0.36;
const CRISIS_INFLATION_RATE_FIAT_CAP = 40;
const SOVEREIGN_DEBT_CRISIS_FIAT_CAP = 36;

/**
 * Crisis path: sharp loss of confidence, debt stress, or inflation shock.
 * Default when `wouldTransitionToBitcoin` is true is gradual.
 */
export function getBitcoinTransitionPath(macro: MacroState): BtcTransitionPath {
    const occurred = new Set(macro.occurredEventIds ?? []);
    if (occurred.has('sovereign_debt_crisis') && macro.fiatConfidence < SOVEREIGN_DEBT_CRISIS_FIAT_CAP) {
        return 'crisis';
    }
    if (macro.fiatConfidence < CRISIS_FIAT_CONFIDENCE) return 'crisis';
    if (macro.cumulativeInflation >= CRISIS_CUMULATIVE_INFLATION) return 'crisis';
    if ((macro.debtToGdp ?? 0) > CRISIS_DEBT_TO_GDP && macro.fiatConfidence < CRISIS_DEBT_FIAT_CAP) {
        return 'crisis';
    }
    if ((macro.inflationRate ?? 0) >= CRISIS_INFLATION_RATE && macro.fiatConfidence < CRISIS_INFLATION_RATE_FIAT_CAP) {
        return 'crisis';
    }
    return 'gradual';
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
