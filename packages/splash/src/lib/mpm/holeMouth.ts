/**
 * Hole mouth: column test, drain removal Y, display warp, fall/inflow.
 *
 * Display warp starts at {@link holeWarpStartY} (above the floor) so approaching
 * soup is already drawn through the gap while still present in 10 Hz snapshots.
 * Drain at {@link holeDrainYMax} removes particles at the bottom of that mapping.
 * Presentation should use {@link soupCanvasY} / {@link warpSoupYForHoleDisplay}
 * rather than importing drain/warp constants.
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

/**
 * Where hole-column display warp begins (above the floor). Fall+drain clears the
 * thin below-floor band within one tick, so soup must stretch into the gap while
 * still above {@link holeFloorTopY} or snapshots clip flat on the white lip.
 */
export function holeWarpStartY(n: number): number {
    return 3 / n;
}

/**
 * Canvas Y (origin top) for soup. Play area is linear; in a hole column, Y
 * stretches from the linear position at {@link holeWarpStartY} down through the
 * floor gap as sim Y goes to {@link holeDrainYMax}.
 */
export function soupCanvasY(
    simY: number,
    arenaHeight: number,
    gridN: number,
    inHoleColumn: boolean
): number {
    const warpStart = holeWarpStartY(gridN);
    if (!inHoleColumn || simY >= warpStart) {
        return (1 - simY) * arenaHeight;
    }

    const drainBottom = holeDrainYMax(gridN, 1 / gridN);
    const span = warpStart - drainBottom;
    const t = span > 1e-12 ? (warpStart - simY) / span : 1;
    const yStart = (1 - warpStart) * arenaHeight;
    const yEnd = arenaHeight;
    return yStart + Math.max(0, Math.min(1, t)) * (yEnd - yStart);
}

/** Unit-square display Y (origin bottom) matching {@link soupCanvasY}. */
export function warpSoupYForHoleDisplay(
    simY: number,
    gridN: number,
    inHoleColumn: boolean
): number {
    return 1 - soupCanvasY(simY, 1, gridN, inHoleColumn);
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

/** Continuous test: particle center is above the open gap (not the painted lip). */
export function isOverHoleGap(
    x: number,
    n: number,
    holeCenters: readonly number[],
    holeRadiusCells: number
): boolean {
    const gx = x * n;
    for (const cx of holeCenters) {
        if (Math.abs(gx - (cx + 0.5)) <= holeRadiusCells + 0.2) return true;
    }
    return false;
}

/**
 * In the hole mouth band: fall through and do not skim horizontally across the gap.
 */
export function applyHoleMouthFall(
    px: number,
    py: number,
    vx: number,
    vy: number,
    n: number,
    holeCenters: readonly number[],
    holeRadiusCells: number
): { vx: number; vy: number } {
    if (py > holeFloorTopY(n) * 4 || !isOverHoleGap(px, n, holeCenters, holeRadiusCells)) {
        return { vx, vy };
    }
    vx *= 0.45;
    if (vy > -14) vy = Math.min(vy, -14);
    return { vx, vy };
}

/**
 * Pull soup on the solid floor lip toward the nearest hole mouth.
 * MPM bottom slip is a discrete cliff at the gap edge; without inflow,
 * piles sit on both sides and never enter the opening.
 */
export function applyHoleMouthInflow(
    px: number,
    py: number,
    vx: number,
    n: number,
    holeCenters: readonly number[],
    holeRadiusCells: number
): number {
    const lipBand = holeFloorTopY(n) * 3;
    if (py > lipBand || isHoleColumnX(px, n, holeCenters, holeRadiusCells)) return vx;

    const gx = px * n;
    let nearestCx = holeCenters[0] ?? n / 2;
    let bestDist = Infinity;
    for (const cx of holeCenters) {
        const dist = Math.abs(gx - (cx + 0.5));
        if (dist < bestDist) {
            bestDist = dist;
            nearestCx = cx;
        }
    }

    const lipReach = holeRadiusCells + 2;
    if (bestDist > lipReach) return vx;

    const targetX = (nearestCx + 0.5) / n;
    const pull = 10 * (1 - bestDist / lipReach);
    if (targetX > px) return Math.max(vx, pull);
    if (targetX < px) return Math.min(vx, -pull);
    return vx;
}
