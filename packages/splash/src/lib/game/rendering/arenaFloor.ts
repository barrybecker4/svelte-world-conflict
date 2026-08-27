/**
 * Arena bottom floor + hole gaps. Fluid uses the same height as the arena so
 * soup lines up with occupancy. Hole-column particles from {@link holeWarpStartY}
 * down to {@link holeDrainYMax} are remapped so they appear to clear the gap
 * while still present in snapshots; drain removes them at the bottom of that
 * mapping.
 */

import { holeDrainYMax, holeWarpStartY } from '$lib/mpm/holeMouth';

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

    const { floorY, floorH } = floorBand(arenaHeight, gridN);
    const drainBottom = holeDrainYMax(gridN, 1 / gridN);
    const span = warpStart - drainBottom;
    const t = span > 1e-12 ? (warpStart - simY) / span : 1;
    const yStart = (1 - warpStart) * arenaHeight;
    const yEnd = floorY + floorH;
    return yStart + Math.max(0, Math.min(1, t)) * (yEnd - yStart);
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
