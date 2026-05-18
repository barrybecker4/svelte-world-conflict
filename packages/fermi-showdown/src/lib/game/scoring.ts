import { logWinklerLoss } from './logWinkler';
import {
    ACCURACY_LOG_PENALTY,
    ACCURACY_MAX,
    INTERVAL_LOSS_SCALE,
    INTERVAL_MAX
} from './scoringSpec';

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
