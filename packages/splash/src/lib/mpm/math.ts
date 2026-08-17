/** 2×2 polar decomposition helpers (row-major). From mls-mpm.js MIT. */

const EPSILON = 1e-6;
const polarR = [0, 0, 0, 0];

function rotationFromTrace(m: number[], out: number[]): number[] {
    const x = m[0]! + m[3]!;
    const y = m[2]! - m[1]!;
    const len2 = x * x + y * y;
    if (len2 < EPSILON * EPSILON) {
        out[0] = 1;
        out[1] = 0;
        out[2] = 0;
        out[3] = 1;
        return out;
    }
    const scale = 1.0 / Math.sqrt(len2);
    const c = x * scale;
    const s = y * scale;
    out[0] = c;
    out[1] = -s;
    out[2] = s;
    out[3] = c;
    return out;
}

/** Polar decomposition M = R S; returns rotation R into scratch. */
export function polarRotation(m: number[]): number[] {
    return rotationFromTrace(m, polarR);
}

export function taitPressure(J: number, bulkModulus: number, gamma: number): number {
    return bulkModulus * (Math.pow(J, -gamma) - 1);
}

export function clampJ(J: number, minJ: number, maxJ: number): number {
    return Math.max(minJ, Math.min(J, maxJ));
}

export function taitWaveSpeed(bulkModulus: number, gamma: number, density: number): number {
    const rho = Math.max(density, 1e-6);
    return Math.sqrt(Math.max(bulkModulus * gamma, 0) / rho);
}
