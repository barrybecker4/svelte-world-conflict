/** Tait EOS helpers for MLS-MPM water (from mls-mpm.js MIT lineage). */

export function taitPressure(J: number, bulkModulus: number, gamma: number): number {
    return bulkModulus * (Math.pow(J, -gamma) - 1);
}

export function clampJ(J: number, minJ: number, maxJ: number): number {
    return Math.max(minJ, Math.min(J, maxJ));
}
