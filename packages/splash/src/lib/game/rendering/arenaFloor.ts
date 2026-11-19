/**
 * Arena floor geometry + Hole mouth presentation facade.
 * Warp/drain math lives in `#lib/mpm/holeMouth.js`; this module composes floor
 * bands and re-exports the display-facing Hole mouth surface so canvas code
 * does not import mpm drain constants.
 */

export {
    isHoleColumnX,
    soupCanvasY,
    warpSoupYForHoleDisplay
} from '#lib/mpm/holeMouth.js';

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
