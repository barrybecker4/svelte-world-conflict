import {
    ACCURACY_LOG_PENALTY,
    ACCURACY_MAX,
    INTERVAL_ALPHA,
    INTERVAL_LOSS_SCALE,
    INTERVAL_MAX,
    INTERVAL_MISS_MULTIPLIER
} from './scoringSpec';

/** Tutorial bullets for accuracy and interval cards; keeps copy aligned with scoringSpec. */
export function buildScoringTutorialBullets(): string[] {
    const pct = Math.round((1 - INTERVAL_ALPHA) * 100);
    return [
        `Accuracy (up to ${ACCURACY_MAX}): points = max(0, ${ACCURACY_MAX} − ${ACCURACY_LOG_PENALTY} × |log₁₀(guess) − log₁₀(truth)|). Exact guess → ${ACCURACY_MAX}; one order of magnitude off → ${ACCURACY_MAX - ACCURACY_LOG_PENALTY}.`,
        `Interval (up to ${INTERVAL_MAX}): Winkler score at α = ${INTERVAL_ALPHA} (${pct}% interval) on a log₁₀ scale. Loss S counts width in orders of magnitude (each factor of 10 = 1); interval points = max(0, round(${INTERVAL_MAX} − ${INTERVAL_LOSS_SCALE} × S)).`,
        `Winkler loss: if truth is inside [low, high], S = log₁₀(high) − log₁₀(low). If outside, add ${INTERVAL_MISS_MULTIPLIER}× the orders of magnitude outside the band (2/α penalty).`,
        `Honest ${pct}% bands maximize expected interval points over many rounds; a tight band that misses scores poorly.`
    ];
}
