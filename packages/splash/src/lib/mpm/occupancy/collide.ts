/**
 * Particle–occupancy collision and crawlspace resolution.
 */

import type { OccupancyFlow } from './flow';

export interface OccupancyCollideParams {
    n: number;
    gutterCells: number;
    topGutterCells: number;
}

export interface OccupancyCollideSoA {
    posX: Float32Array;
    posY: Float32Array;
    velX: Float32Array;
    velY: Float32Array;
}

/**
 * Resolve occupancy collision. Returns wall-impact speed (unit-square/sim-sec)
 * when a play-area particle hits a solid face; 0 otherwise.
 */
export function collideParticleWithOccupancy(
    soa: OccupancyCollideSoA,
    p: number,
    flow: OccupancyFlow,
    params: OccupancyCollideParams,
    px: number,
    py: number,
    vx: number,
    vy: number,
    dt: number,
    syrupAmount: number,
    nextRandom: () => number
): number {
    const { n, gutterCells: sideGutter, topGutterCells: topGutter } = params;
    const inTopGutter = py >= (n - topGutter) / n;
    const inLeftGutter = px < sideGutter / n;
    const inRightGutter = px > 1 - sideGutter / n;
    const edge = 0.4 / n;
    let nx = Math.max(edge, Math.min(1 - edge, px + vx * dt));
    let ny = Math.max(edge, Math.min(1 - edge, py + vy * dt));
    let wallImpact = 0;

    const { i: ci, j: cj } = flow.cellAt(nx, ny);
    const gutterBottomY = (n - topGutter) / n;
    const inSideGutter = inLeftGutter || inRightGutter;
    if (flow.isOccupied(ci, cj)) {
        // Flush gutter-edge walls are overflow pipes only from inside the gutter
        // (or the top channel). Play-area hits must bounce, not teleport through.
        if (ci <= sideGutter && cj < n - topGutter && (inLeftGutter || inTopGutter)) {
            nx = Math.max(edge, (sideGutter - 0.55) / n);
        } else if (
            ci >= n - 1 - sideGutter &&
            cj < n - topGutter &&
            (inRightGutter || inTopGutter)
        ) {
            nx = Math.min(1 - edge, 1 - (sideGutter - 0.55) / n);
        } else if (inSideGutter) {
            nx = px;
        } else {
            const { i: pxI } = flow.cellAt(px, py);
            const { j: pyJ } = flow.cellAt(px, py);
            if (!flow.isOccupied(pxI, cj)) {
                nx = px;
                wallImpact = Math.abs(soa.velX[p]!);
                if (
                    syrupAmount < 0.4 &&
                    cj > 0 &&
                    !flow.isOccupied(ci, cj - 1)
                ) {
                    const slide = 4.5 * (1 - syrupAmount);
                    if (ci > pxI) soa.velX[p] = Math.max(soa.velX[p]!, slide);
                    else if (ci < pxI) soa.velX[p] = Math.min(soa.velX[p]!, -slide);
                    soa.velY[p] = Math.min(soa.velY[p]!, -slide * 0.4);
                } else if (syrupAmount > 0.4) {
                    soa.velX[p]! *= 1 - 0.45 * syrupAmount;
                } else {
                    soa.velX[p] = 0;
                }
            } else if (!flow.isOccupied(ci, pyJ)) {
                ny = py;
                const impact = Math.abs(soa.velY[p]!);
                wallImpact = impact;
                if (soa.velY[p]! < 0) soa.velY[p] = 0;
                if (syrupAmount < 0.08) {
                    soa.velX[p]! += (nextRandom() * 2 - 1) * impact * 0.8;
                } else if (syrupAmount > 0.4) {
                    soa.velX[p]! *= 1 - 0.45 * syrupAmount;
                }
            } else {
                nx = px;
                ny = py;
                wallImpact = Math.hypot(soa.velX[p]!, soa.velY[p]!);
                soa.velX[p] = 0;
                soa.velY[p] = 0;
            }
        }
    } else if (
        !inLeftGutter &&
        !inRightGutter &&
        nx >= sideGutter / n &&
        nx <= 1 - sideGutter / n &&
        py >= gutterBottomY - 0.5 / n &&
        ny < gutterBottomY
    ) {
        const brimJ = n - topGutter - 1;
        if (brimJ >= 0 && flow.isOccupied(ci, brimJ)) {
            ny = gutterBottomY + 0.2 / n;
            const down = Math.max(0, -soa.velY[p]!);
            if (down > 0) wallImpact = down;
            soa.velY[p] = Math.max(soa.velY[p]!, 0);
        }
    }

    const crawl = flow.resolveCrawlspaceMove(nx, ny, px, py, inLeftGutter, inRightGutter);
    nx = crawl.nx;
    ny = crawl.ny;
    if (crawl.vxMode === 'min0') soa.velX[p] = Math.min(soa.velX[p]!, 0);
    else if (crawl.vxMode === 'max0') soa.velX[p] = Math.max(soa.velX[p]!, 0);
    else if (crawl.vxMode === 'zero') soa.velX[p] = 0;

    soa.posX[p] = nx;
    soa.posY[p] = ny;
    const { i: fi, j: fj } = flow.cellAt(soa.posX[p]!, soa.posY[p]!);
    if (flow.isOccupied(fi, fj)) {
        soa.posX[p] = px;
        soa.posY[p] =
            inTopGutter && !inLeftGutter && !inRightGutter
                ? Math.max(py, gutterBottomY + 0.25 / n)
                : py;
        const { i: ei, j: ej } = flow.cellAt(soa.posX[p]!, soa.posY[p]!);
        if (flow.isOccupied(ei, ej)) {
            soa.posX[p] = px;
            soa.posY[p] = py;
        }
    }

    if (syrupAmount < 0.4) {
        applyTreadHop(soa, p, flow, n, soa.posX[p]!, soa.posY[p]!, syrupAmount);
    }
    applyAdjacentWallSlip(soa, p, flow, n, soa.posX[p]!, soa.posY[p]!);
    return wallImpact;
}

/** Kill velocity into an orthogonally adjacent wall; does not reach across a gap. */
function applyAdjacentWallSlip(
    soa: OccupancyCollideSoA,
    p: number,
    flow: OccupancyFlow,
    n: number,
    x: number,
    y: number
): void {
    const { i, j } = flow.cellAt(x, y);
    if (i > 0 && flow.isOccupied(i - 1, j)) soa.velX[p] = Math.max(0, soa.velX[p]!);
    if (i < n - 1 && flow.isOccupied(i + 1, j)) soa.velX[p] = Math.min(0, soa.velX[p]!);
}

/** Slide off a stair tread this particle is sitting on — not nearby empty space. */
function applyTreadHop(
    soa: OccupancyCollideSoA,
    p: number,
    flow: OccupancyFlow,
    n: number,
    x: number,
    y: number,
    syrupAmount: number
): void {
    const slide = 4.5 * (1 - syrupAmount);
    if (slide <= 0.5) return;
    const { i, j } = flow.cellAt(x, y);
    if (j <= 0 || !flow.isOccupied(i, j - 1)) return;
    const stepR = i < n - 1 && !flow.isOccupied(i + 1, j) && !flow.isOccupied(i + 1, j - 1);
    const stepL = i > 0 && !flow.isOccupied(i - 1, j) && !flow.isOccupied(i - 1, j - 1);
    if (stepR) {
        soa.velX[p] = Math.max(soa.velX[p]!, slide);
        soa.velY[p] = Math.min(soa.velY[p]!, -slide * 0.4);
    }
    if (stepL) {
        soa.velX[p] = Math.min(soa.velX[p]!, -slide);
        soa.velY[p] = Math.min(soa.velY[p]!, -slide * 0.4);
    }
}
