/**
 * Overflow channel + gutter seepage velocity adjustments.
 */

import type { OccupancyFlow } from './occupancyFlow';
import { SEEPAGE_MIN_ROW } from './occupancyFlow';

export interface OverflowSeepageParams {
    n: number;
    gutterCells: number;
    topGutterCells: number;
}

export function applyOverflowAndSeepage(
    flow: OccupancyFlow,
    params: OverflowSeepageParams,
    px: number,
    py: number,
    vx: number,
    vy: number,
    sampleGridPresence: (i: number, j: number) => number
): { vx: number; vy: number } {
    const { n, gutterCells: sideGutter, topGutterCells: topGutter } = params;
    const inTopGutter = py >= (n - topGutter) / n;
    const inLeftGutter = px < sideGutter / n;
    const inRightGutter = px > 1 - sideGutter / n;
    const { i: xi, j: yj } = flow.cellAt(px, py);

    if (inTopGutter && Math.abs(vy) < 3) {
        const dir = flow.overflowSpillDir(px);
        const spill = 8;
        if (dir !== 0 && vx * dir < spill) vx = dir * spill;
    }
    if ((inLeftGutter || inRightGutter) && !inTopGutter) {
        const wallI = inLeftGutter ? sideGutter : n - 1 - sideGutter;
        const windowHere = flow.leftWindowAt(yj) || flow.rightWindowAt(yj);
        if (!windowHere) {
            const above = yj < n - 1 && flow.isOccupied(wallI, yj + 1);
            const below = yj > 0 && flow.isOccupied(wallI, yj - 1);
            if (flow.isOccupied(wallI, yj) && (above || below) && vy > -8) vy = -8;
        }
    }
    if (yj < n - topGutter) {
        const seepLeft =
            !inLeftGutter &&
            !inRightGutter &&
            xi >= sideGutter + 1 &&
            xi <= sideGutter + 3 &&
            yj >= SEEPAGE_MIN_ROW &&
            flow.gapOpensToGutter(-1, xi, yj);
        const seepRight =
            !inLeftGutter &&
            !inRightGutter &&
            xi <= n - 2 - sideGutter &&
            xi >= n - sideGutter - 4 &&
            yj >= SEEPAGE_MIN_ROW &&
            flow.gapOpensToGutter(1, xi, yj);
        if (seepLeft && vx > -5) {
            vx = -5;
        } else if (seepRight && vx < 5) {
            vx = 5;
        } else if (!inLeftGutter && !inRightGutter) {
            ({ vx, vy } = flow.windowDensityBoost(xi, yj, vx, vy, sampleGridPresence));
        }
        if (
            xi <= sideGutter + 5 &&
            flow.isOccupied(sideGutter, yj) &&
            !flow.isOccupied(sideGutter + 1, yj) &&
            vx <= 0.5 &&
            vx > -8
        ) {
            vx = -8;
        }
        if (
            xi >= n - sideGutter - 6 &&
            flow.isOccupied(n - 1 - sideGutter, yj) &&
            !flow.isOccupied(n - 2 - sideGutter, yj) &&
            vx >= -0.5 &&
            vx < 8
        ) {
            vx = 8;
        }
    }
    return { vx, vy };
}
