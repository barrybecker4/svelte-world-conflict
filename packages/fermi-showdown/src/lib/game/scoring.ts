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

export function accuracyScore(guess: number, truth: number): number {
    if (!Number.isFinite(guess) || !Number.isFinite(truth) || guess <= 0 || truth <= 0) {
        return 0;
    }
    const logError = Math.abs(Math.log10(guess) - Math.log10(truth));
    return Math.max(0, Math.round(ACCURACY_MAX - logError * ACCURACY_LOG_PENALTY));
}

export function intervalScore(low: number, high: number, truth: number): number {
    const loss = logWinklerLoss(low, high, truth);
    if (loss === null) return 0;
    return Math.max(0, Math.round(INTERVAL_MAX - INTERVAL_LOSS_SCALE * loss));
}

/** @deprecated Use intervalScore; axis args are ignored. */
export function calibrationScore(
    low: number,
    high: number,
    truth: number,
    _axisMin?: number,
    _axisMax?: number
): number {
    return intervalScore(low, high, truth);
}

export function totalScore(
    guess: number,
    low: number,
    high: number,
    truth: number,
    _axisMin?: number,
    _axisMax?: number
): number {
    return accuracyScore(guess, truth) + intervalScore(low, high, truth);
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
