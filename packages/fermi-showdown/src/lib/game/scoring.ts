import type { RoundBreakdown } from './types';
import { logWinklerLoss } from './logWinkler';
import {
    ACCURACY_LOG_PENALTY,
    ACCURACY_MAX,
    INTERVAL_LOSS_SCALE,
    INTERVAL_MAX
} from './scoringSpec';

export type RoundScoreRow = RoundBreakdown['bySlot'][string];

export { ACCURACY_MAX, ACCURACY_LOG_PENALTY, INTERVAL_MAX, INTERVAL_ALPHA, INTERVAL_LOSS_SCALE } from './scoringSpec';
export { logWinklerLoss } from './logWinkler';

/** Matches logSliderMap step quantization (0 = axisMin, 1000 = axisMax). */
const LOG_AXIS_STEPS = 1000;

/** True when the player's band uses the full log-scale axis (no interval bonus). */
export function intervalSpansFullAxis(
    low: number,
    high: number,
    axisMin: number,
    axisMax: number
): boolean {
    if (
        !Number.isFinite(low) ||
        !Number.isFinite(high) ||
        !Number.isFinite(axisMin) ||
        !Number.isFinite(axisMax) ||
        axisMin <= 0 ||
        axisMax <= 0 ||
        axisMin >= axisMax
    ) {
        return false;
    }
    const lo = Math.log10(axisMin);
    const hi = Math.log10(axisMax);
    const span = hi - lo;
    if (span <= 0) return false;
    const clampedLow = Math.max(axisMin, Math.min(axisMax, low));
    const clampedHigh = Math.max(axisMin, Math.min(axisMax, high));
    const sL = Math.round(((Math.log10(clampedLow) - lo) / span) * LOG_AXIS_STEPS);
    const sH = Math.round(((Math.log10(clampedHigh) - lo) / span) * LOG_AXIS_STEPS);
    return sL === 0 && sH === LOG_AXIS_STEPS;
}

export function accuracyScore(guess: number, truth: number): number {
    if (!Number.isFinite(guess) || !Number.isFinite(truth) || guess <= 0 || truth <= 0) {
        return 0;
    }
    const logError = Math.abs(Math.log10(guess) - Math.log10(truth));
    return Math.max(0, Math.round(ACCURACY_MAX - logError * ACCURACY_LOG_PENALTY));
}

export function intervalScore(
    low: number,
    high: number,
    truth: number,
    axisMin?: number,
    axisMax?: number
): number {
    if (
        axisMin != null &&
        axisMax != null &&
        intervalSpansFullAxis(low, high, axisMin, axisMax)
    ) {
        return 0;
    }
    const loss = logWinklerLoss(low, high, truth);
    if (loss === null) return 0;
    return Math.max(0, Math.round(INTERVAL_MAX - INTERVAL_LOSS_SCALE * loss));
}

/** @deprecated Use intervalScore. */
export function calibrationScore(
    low: number,
    high: number,
    truth: number,
    axisMin?: number,
    axisMax?: number
): number {
    return intervalScore(low, high, truth, axisMin, axisMax);
}

export function totalScore(
    guess: number,
    low: number,
    high: number,
    truth: number,
    axisMin?: number,
    axisMax?: number
): number {
    return accuracyScore(guess, truth) + intervalScore(low, high, truth, axisMin, axisMax);
}

/** Positive when `a` beats `b` for round leadership (higher total, then accuracy, calibration, lower Winkler loss). */
export function compareRoundScores(a: RoundScoreRow, b: RoundScoreRow): number {
    if (a.total !== b.total) return a.total - b.total;
    if (a.accuracy !== b.accuracy) return a.accuracy - b.accuracy;
    if (a.calibration !== b.calibration) return a.calibration - b.calibration;
    const wa =
        a.intervalWinklerLoss != null && Number.isFinite(a.intervalWinklerLoss)
            ? a.intervalWinklerLoss
            : Infinity;
    const wb =
        b.intervalWinklerLoss != null && Number.isFinite(b.intervalWinklerLoss)
            ? b.intervalWinklerLoss
            : Infinity;
    if (wa !== wb) return wb - wa;
    return 0;
}

/** Single round winner among tied totals; lower slot index breaks remaining ties. */
export function pickRoundLeaderSlot(
    entries: { slotIndex: number; row: RoundScoreRow }[]
): number | null {
    if (entries.length === 0) return null;
    let best = entries[0]!;
    for (let i = 1; i < entries.length; i++) {
        const cur = entries[i]!;
        const cmp = compareRoundScores(cur.row, best.row);
        if (cmp > 0 || (cmp === 0 && cur.slotIndex < best.slotIndex)) {
            best = cur;
        }
    }
    return best.slotIndex;
}
