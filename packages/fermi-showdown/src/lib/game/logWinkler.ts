import { INTERVAL_ALPHA } from './scoringSpec';

/**
 * Winkler interval score on a log₁₀ scale (loss in decades; lower is better).
 *
 * Let L = log₁₀(low), H = log₁₀(high), y = log₁₀(truth), w = H − L.
 * - Hit (L ≤ y ≤ H): S = w
 * - Miss low (y < L): S = w + (2/α)(L − y)
 * - Miss high (y > H): S = w + (2/α)(y − H)
 */
export function logWinklerLoss(
    low: number,
    high: number,
    truth: number,
    alpha: number = INTERVAL_ALPHA
): number | null {
    if (
        !Number.isFinite(low) ||
        !Number.isFinite(high) ||
        !Number.isFinite(truth) ||
        !Number.isFinite(alpha) ||
        low <= 0 ||
        high <= 0 ||
        truth <= 0 ||
        alpha <= 0 ||
        low > high
    ) {
        return null;
    }
    const L = Math.log10(low);
    const H = Math.log10(high);
    const y = Math.log10(truth);
    const w = H - L;
    const missScale = 2 / alpha;
    if (y < L) {
        return w + missScale * (L - y);
    }
    if (y > H) {
        return w + missScale * (y - H);
    }
    return w;
}
