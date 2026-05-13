export function accuracyScore(guess: number, truth: number): number {
    if (!Number.isFinite(guess) || !Number.isFinite(truth) || guess <= 0 || truth <= 0) {
        return 0;
    }
    const logError = Math.abs(Math.log10(guess) - Math.log10(truth));
    const maxScore = 50;
    return Math.max(0, Math.round(maxScore - logError * 20));
}

export function calibrationScore(low: number, high: number, truth: number): number {
    if (!Number.isFinite(low) || !Number.isFinite(high) || !Number.isFinite(truth) || low <= 0 || high <= 0 || truth <= 0) {
        return 0;
    }
    if (low > high) return 0;
    const containsTruth = truth >= low && truth <= high;
    if (!containsTruth) return 0;
    const logWidth = Math.log10(high) - Math.log10(low);
    const maxScore = 50;
    return Math.max(0, Math.round(maxScore - logWidth * 15));
}

export function totalScore(guess: number, low: number, high: number, truth: number): number {
    return accuracyScore(guess, truth) + calibrationScore(low, high, truth);
}
