/**
 * Hole-mouth vertical bounds and column test.
 *
 * Drain depth and display mapping share {@link holeDrainYMax}: soup must enter
 * the floor gap (below 1/n) and reach this Y so it appears to clear the opening
 * before removal, while staying high enough for drain to keep up with emit.
 */

/** MPM domain edge — particles cannot stably go below this. */
export function mpmEdgeY(n: number): number {
    return 0.4 / n;
}

/**
 * Sim-Y at which hole soup is removed — bottom of the visible gap mapping.
 * Below the floor line (1/n) so particles are drawn through the hole first;
 * above {@link mpmEdgeY} so the mouth stays reachable and does not flood.
 */
export function holeDrainYMax(n: number, _boundary: number): number {
    return 0.55 / n;
}

/** Top of the floor / hole-gap band in sim Y. */
export function holeFloorTopY(n: number): number {
    return 1 / n;
}

/** True when unit-square x lies in a hole mouth column. */
export function isHoleColumnX(
    x: number,
    n: number,
    holeCenters: readonly number[],
    holeRadiusCells: number
): boolean {
    const i = Math.min(n - 1, Math.max(0, Math.floor(x * n)));
    for (const cx of holeCenters) {
        const di = i - cx;
        if (di * di <= holeRadiusCells * holeRadiusCells) return true;
    }
    return false;
}
