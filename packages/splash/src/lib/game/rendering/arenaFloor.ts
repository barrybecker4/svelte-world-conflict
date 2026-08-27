/**
 * Arena bottom floor + hole gaps. Fluid uses the same height as the arena so
 * soup lines up with occupancy. Hole-column particles below the floor line are
 * remapped so they appear to clear the gap; drain removes them at the bottom
 * of that mapping ({@link holeDrainYMax}).
 */

import { holeDrainYMax, holeFloorTopY } from '$lib/mpm/holeMouth';

export function floorBand(
    arenaHeight: number,
    gridN: number
): { floorY: number; floorH: number } {
    const floorH = arenaHeight / gridN;
    return { floorH, floorY: arenaHeight - floorH };
}

export function fluidRenderHeight(arenaHeight: number): number {
    return arenaHeight;
}

/**
 * Canvas Y (origin top) for soup. Play area is linear; in a hole mouth below
 * the floor line, Y stretches from floor top → floor bottom as sim Y goes from
 * {@link holeFloorTopY} → {@link holeDrainYMax}.
 */
export function soupCanvasY(
    simY: number,
    arenaHeight: number,
    gridN: number,
    inHoleColumn: boolean
): number {
    const floorTop = holeFloorTopY(gridN);
    if (!inHoleColumn || simY >= floorTop) {
        return (1 - simY) * arenaHeight;
    }

    const { floorY, floorH } = floorBand(arenaHeight, gridN);
    const drainBottom = holeDrainYMax(gridN, 1 / gridN);
    const span = floorTop - drainBottom;
    const t = span > 1e-12 ? (floorTop - simY) / span : 1;
    return floorY + Math.max(0, Math.min(1, t)) * floorH;
}

export function warpSoupYForHoleDisplay(
    simY: number,
    gridN: number,
    inHoleColumn: boolean
): number {
    return 1 - soupCanvasY(simY, 1, gridN, inHoleColumn);
}

export function occupancyCellCenterY(j: number, arenaHeight: number, gridN: number): number {
    const cellH = arenaHeight / gridN;
    return (gridN - 1 - j + 0.5) * cellH;
}

export interface HoleGap {
    left: number;
    right: number;
}

export function holeFloorGaps(
    centers: readonly number[],
    holeRadius: number,
    cellW: number
): HoleGap[] {
    return centers.map(cx => ({
        left: (cx - holeRadius) * cellW,
        right: (cx + holeRadius + 1) * cellW
    }));
}
