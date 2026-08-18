/**
 * Occupancy-flow queries for Splash: overflow spill, crawlspace seal,
 * wall windows, and gutter seepage. Pure geometry over the occupancy grid.
 */

import { cellIndex, isHoleMouth } from './occupancy';
import { overflowSpillDir as computeOverflowSpillDir } from './overflowSpill';

const WALL_WINDOW_SCAN = 8;
const CRAWLSPACE_UP_SCAN = 12;
const CRAWLSPACE_DOWN_SCAN = 16;
/** Rows below this are ignored for window / seepage boosts (near holes). */
export const SEEPAGE_MIN_ROW = 11;

export type GutterSide = -1 | 1;

export interface OccupancyFlowParams {
    n: number;
    gutterCells: number;
    topGutterCells: number;
    holeRadiusCells: number;
}

export class OccupancyFlow {
    readonly occupancy: Uint8Array;
    readonly params: OccupancyFlowParams;
    holeCenters: number[];

    private leftWindowRow: Uint8Array;
    private rightWindowRow: Uint8Array;

    constructor(occupancy: Uint8Array, params: OccupancyFlowParams, holeCenters: number[]) {
        this.occupancy = occupancy;
        this.params = params;
        this.holeCenters = holeCenters;
        this.leftWindowRow = new Uint8Array(params.n);
        this.rightWindowRow = new Uint8Array(params.n);
    }

    cellAt(x: number, y: number): { i: number; j: number } {
        const n = this.params.n;
        return {
            i: Math.min(n - 1, Math.max(0, Math.floor(x * n))),
            j: Math.min(n - 1, Math.max(0, Math.floor(y * n)))
        };
    }

    isOccupied(i: number, j: number): boolean {
        const { n } = this.params;
        if (i < 0 || j < 0 || i >= n || j >= n) return false;
        return this.occupancy[cellIndex(i, j, n)] === 1;
    }

    occupiedAt(x: number, y: number): boolean {
        const { i, j } = this.cellAt(x, y);
        return this.isOccupied(i, j);
    }

    crawlspaceAt(x: number, y: number): boolean {
        const { i, j } = this.cellAt(x, y);
        return this.isCrawlspace(i, j);
    }

    isBlocked(x: number, y: number): boolean {
        return this.occupiedAt(x, y) || this.crawlspaceAt(x, y);
    }

    leftWindowAt(yj: number): boolean {
        return this.leftWindowRow[yj] === 1;
    }

    rightWindowAt(yj: number): boolean {
        return this.rightWindowRow[yj] === 1;
    }

    /**
     * Spill toward the nearer outside of the local basin at the brim row.
     * Arena-center is wrong: a bowl on the left would send every drop left.
     */
    overflowSpillDir(px: number): number {
        return computeOverflowSpillDir(
            px,
            this.params.n,
            this.params.topGutterCells,
            this.params.gutterCells,
            (i, j) => this.isOccupied(i, j)
        );
    }

    /** Empty cell under a floor that seals to a gutter — not a window or a short lip. */
    isCrawlspace(i: number, j: number): boolean {
        const n = this.params.n;
        const side = this.params.gutterCells;
        if (i < side || i >= n - side) return false;
        if (this.isOccupied(i, j)) return false;
        if (isHoleMouth(i, j, this.holeCenters, this.params.holeRadiusCells)) return false;
        const maxK = Math.min(n - 1, j + CRAWLSPACE_UP_SCAN);
        for (let k = j + 1; k <= maxK; k++) {
            if (!this.isOccupied(i, k)) continue;
            if (!this.shelfSealsToGutter(i, k)) continue;
            const minB = Math.max(0, j - CRAWLSPACE_DOWN_SCAN);
            for (let b = j - 1; b >= minB; b--) {
                if (this.isOccupied(i, b)) return false;
            }
            return true;
        }
        return false;
    }

    /** True when occupancy at (i,k) is a continuous floor out to the nearer gutter. */
    shelfSealsToGutter(i: number, k: number): boolean {
        const n = this.params.n;
        const side = this.params.gutterCells;
        if (i < n / 2) {
            for (let x = i; x >= side; x--) {
                if (!this.isOccupied(x, k)) return false;
            }
            return true;
        }
        for (let x = i; x <= n - 1 - side; x++) {
            if (!this.isOccupied(x, k)) return false;
        }
        return true;
    }

    /** Opening in a vertical wall: empty here, solid above and below. */
    isWallWindow(i: number, j: number): boolean {
        const n = this.params.n;
        if (i < 0 || i >= n || this.isOccupied(i, j)) return false;
        let above = false;
        let below = false;
        const maxK = Math.min(n - 1, j + WALL_WINDOW_SCAN);
        for (let k = j + 1; k <= maxK; k++) {
            if (this.isOccupied(i, k)) {
                above = true;
                break;
            }
        }
        const minK = Math.max(0, j - WALL_WINDOW_SCAN);
        for (let k = j - 1; k >= minK; k--) {
            if (this.isOccupied(i, k)) {
                below = true;
                break;
            }
        }
        return above && below;
    }

    refreshWindowRows(): void {
        const n = this.params.n;
        const side = this.params.gutterCells;
        this.leftWindowRow.fill(0);
        this.rightWindowRow.fill(0);
        for (let j = SEEPAGE_MIN_ROW; j < n - this.params.topGutterCells; j++) {
            if (this.isWallWindow(side, j) || this.isWallWindow(side + 1, j)) {
                this.leftWindowRow[j] = 1;
            }
            if (this.isWallWindow(n - 1 - side, j) || this.isWallWindow(n - 2 - side, j)) {
                this.rightWindowRow[j] = 1;
            }
        }
    }

    /** True when occupancy does not block a horizontal path into the given gutter. */
    rowClearToGutter(side: GutterSide, xi: number, yj: number): boolean {
        const n = this.params.n;
        const gutter = this.params.gutterCells;
        if (side < 0) {
            for (let i = xi - 1; i >= gutter; i--) {
                if (this.isOccupied(i, yj)) return false;
            }
            return xi > 0;
        }
        for (let i = xi + 1; i <= n - 1 - gutter; i++) {
            if (this.isOccupied(i, yj)) return false;
        }
        return xi < n - 1;
    }

    /** Hole in a wall that opens toward the gutter (not an open basin). */
    gapOpensToGutter(side: GutterSide, xi: number, yj: number): boolean {
        if (!this.rowClearToGutter(side, xi, yj)) return false;
        const n = this.params.n;
        const gutter = this.params.gutterCells;
        if (side < 0) {
            for (let i = xi - 1; i >= gutter; i--) {
                if (this.hasNeighborOccupancy(i, yj, n)) return true;
            }
            return false;
        }
        for (let i = xi + 1; i <= n - 1 - gutter; i++) {
            if (this.hasNeighborOccupancy(i, yj, n)) return true;
        }
        return false;
    }

    private hasNeighborOccupancy(i: number, yj: number, n: number): boolean {
        if (yj > 0 && this.isOccupied(i, yj - 1)) return true;
        if (yj < n - 1 && this.isOccupied(i, yj + 1)) return true;
        if (yj > 1 && this.isOccupied(i, yj - 2)) return true;
        if (yj < n - 2 && this.isOccupied(i, yj + 2)) return true;
        return false;
    }

    /**
     * Painted floors must not leak through the gutter into the crawlspace
     * underneath; that path drains bowls into the holes so they never fill.
     */
    resolveCrawlspaceMove(
        nx: number,
        ny: number,
        px: number,
        py: number,
        inLeftGutter: boolean,
        inRightGutter: boolean
    ): { nx: number; ny: number; vxMode: 'none' | 'min0' | 'max0' | 'zero' } {
        const n = this.params.n;
        const sideGutter = this.params.gutterCells;
        const ni = Math.min(n - 1, Math.max(0, Math.floor(nx * n)));
        const nj = Math.min(n - 1, Math.max(0, Math.floor(ny * n)));
        if (!this.isCrawlspace(ni, nj)) return { nx, ny, vxMode: 'none' };

        const oi = Math.min(n - 1, Math.max(0, Math.floor(px * n)));
        const alreadyUnder = this.isCrawlspace(
            oi,
            Math.min(n - 1, Math.max(0, Math.floor(py * n)))
        );
        if (inLeftGutter || (alreadyUnder && ni < n / 2)) {
            return {
                nx: Math.min(nx, (sideGutter - 0.55) / n),
                ny,
                vxMode: 'min0'
            };
        }
        if (inRightGutter || (alreadyUnder && ni >= n / 2)) {
            return {
                nx: Math.max(nx, 1 - (sideGutter - 0.55) / n),
                ny,
                vxMode: 'max0'
            };
        }
        return { nx: px, ny: py, vxMode: 'zero' };
    }

    /**
     * Boost velocity when a packed gutter sits next to a wall window into an emptier play area.
     * `sampleMass` should return node *presence* (0 or 1), not raw P2G mass — a dense gutter
     * would otherwise overpower seepage into an empty drain channel.
     */
    windowDensityBoost(
        xi: number,
        yj: number,
        vx: number,
        vy: number,
        sampleMass: (i: number, j: number) => number
    ): { vx: number; vy: number } {
        const n = this.params.n;
        const sideGutter = this.params.gutterCells;
        const leftWindow = this.leftWindowRow[yj] === 1;
        const rightWindow = this.rightWindowRow[yj] === 1;
        if (leftWindow && xi <= sideGutter + 4) {
            const gutterMass =
                sampleMass(0, yj) + sampleMass(1, yj) + sampleMass(sideGutter, yj);
            const playMass =
                sampleMass(sideGutter + 3, yj) +
                sampleMass(sideGutter + 4, yj) +
                sampleMass(sideGutter + 5, yj);
            if (gutterMass > playMass + 0.4) {
                if (vx < 7) vx = 7;
                if (vy < -3) vy = -3;
            }
        }
        if (rightWindow && xi >= n - 5 - sideGutter) {
            const gutterMass =
                sampleMass(n, yj) + sampleMass(n - 1, yj) + sampleMass(n - sideGutter, yj);
            const playMass =
                sampleMass(n - 3 - sideGutter, yj) +
                sampleMass(n - 4 - sideGutter, yj) +
                sampleMass(n - 5 - sideGutter, yj);
            if (gutterMass > playMass + 0.4) {
                if (vx > -7) vx = -7;
                if (vy < -3) vy = -3;
            }
        }
        return { vx, vy };
    }
}
