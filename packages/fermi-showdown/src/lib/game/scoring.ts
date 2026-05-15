const ACCURACY_MAX = 60;
const ACCURACY_LOG_PENALTY = 24;

const CALIBRATION_MAX = 40;
const CALIBRATION_WIDTH_PENALTY = 12;

export function accuracyScore(guess: number, truth: number): number {
    if (!Number.isFinite(guess) || !Number.isFinite(truth) || guess <= 0 || truth <= 0) {
        return 0;
    }
    const logError = Math.abs(Math.log10(guess) - Math.log10(truth));
    return Math.max(0, Math.round(ACCURACY_MAX - logError * ACCURACY_LOG_PENALTY));
}

export function calibrationScore(low: number, high: number, truth: number, axisMin: number, axisMax: number): number {
    if (
        !Number.isFinite(low) ||
        !Number.isFinite(high) ||
        !Number.isFinite(truth) ||
        !Number.isFinite(axisMin) ||
        !Number.isFinite(axisMax) ||
        low <= 0 ||
        high <= 0 ||
        truth <= 0 ||
        axisMin <= 0 ||
        axisMax <= 0
    ) {
        return 0;
    }
    if (low > high || axisMin >= axisMax) return 0;
    const containsTruth = truth >= low && truth <= high;
    if (!containsTruth) return 0;
    const logWidth = Math.log10(high) - Math.log10(low);
    const axisLogSpan = Math.log10(axisMax) - Math.log10(axisMin);
    if (!(axisLogSpan > 0)) return 0;
    const base = Math.max(0, CALIBRATION_MAX - logWidth * CALIBRATION_WIDTH_PENALTY);
    const coverage = Math.min(1, Math.max(0, logWidth / axisLogSpan));
    const scaled = base * (1 - coverage);
    return Math.max(0, Math.round(scaled));
}

export function totalScore(
    guess: number,
    low: number,
    high: number,
    truth: number,
    axisMin: number,
    axisMax: number
): number {
    return accuracyScore(guess, truth) + calibrationScore(low, high, truth, axisMin, axisMax);
}
