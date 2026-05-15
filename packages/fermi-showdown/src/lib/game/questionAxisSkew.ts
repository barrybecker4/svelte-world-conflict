import type { FermiQuestion } from './types';

/** FNV-1a 32-bit → [0, 1) */
function hashUnit01(input: string): number {
    let h = 2166136261;
    for (let i = 0; i < input.length; i++) {
        h ^= input.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return (h >>> 0) / 4294967296;
}

/**
 * Maps seed to a fraction along the log-axis (distance from axisMin toward axisMax) that avoids
 * the middle third so the answer marker is often toward the bar ends, while keeping gameplay fair.
 */
export function truthLogFractionFromSeed(seed: string): number {
    const u = hashUnit01(seed);
    if (u < 0.5) {
        return 0.08 + (u * 2) * (0.3 - 0.08);
    }
    return 0.7 + ((u - 0.5) * 2) * (0.92 - 0.7);
}

const MIN_LOG_SPAN = 1e-9;

/**
 * Slides [axisMin, axisMax] along the log axis without changing the decade span, so calibration
 * (which uses log span) stays identical while the true answer appears left or right more often.
 */
export function skewQuestionAxis(q: FermiQuestion, sessionKey: string): FermiQuestion {
    const { axisMin, axisMax, truth } = q;
    if (
        !Number.isFinite(axisMin) ||
        !Number.isFinite(axisMax) ||
        !Number.isFinite(truth) ||
        axisMin <= 0 ||
        axisMax <= 0 ||
        truth <= 0 ||
        axisMin >= axisMax
    ) {
        return q;
    }
    const L = Math.log10(axisMin);
    const H = Math.log10(axisMax);
    const T = Math.log10(truth);
    const span = H - L;
    if (!(span > MIN_LOG_SPAN) || !(L < T && T < H)) {
        return q;
    }
    const f = truthLogFractionFromSeed(sessionKey);
    const L2 = T - f * span;
    const H2 = L2 + span;
    const nextMin = Math.pow(10, L2);
    const nextMax = Math.pow(10, H2);
    if (!(nextMin < truth && truth < nextMax)) {
        return q;
    }
    return { ...q, axisMin: nextMin, axisMax: nextMax };
}
