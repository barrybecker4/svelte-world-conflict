import { describe, expect, it } from 'vitest';
import { cellIndex, createEmptyOccupancy, holeCentersForColors } from '$lib/mpm/occupancy';
import { OccupancyFlow } from '$lib/mpm/occupancyFlow';

const n = 80;
const gutter = 2;
const top = 4;
const holeR = 4;

function makeFlow(occ?: Uint8Array, colorCount = 2): OccupancyFlow {
    const occupancy = occ ?? createEmptyOccupancy(n);
    const holes = holeCentersForColors(colorCount, n, gutter);
    return new OccupancyFlow(
        occupancy,
        { n, gutterCells: gutter, topGutterCells: top, holeRadiusCells: holeR },
        holes
    );
}

function stamp(occ: Uint8Array, i: number, j: number): void {
    occ[cellIndex(i, j, n)] = 1;
}

describe('OccupancyFlow', () => {
    it('overflow spills toward the nearer rim of a left-side bowl, not arena center', () => {
        const occ = createEmptyOccupancy(n);
        const brimJ = n - top - 1;
        // Bowl on the left half: walls at 10 and 30, open space between.
        for (let j = 40; j <= brimJ; j++) {
            stamp(occ, 10, j);
            stamp(occ, 30, j);
        }
        for (let i = 10; i <= 30; i++) stamp(occ, i, 40);
        const flow = makeFlow(occ);
        // Particle sitting on the brim between the walls, closer to the left rim.
        const px = (14 + 0.5) / n;
        expect(flow.overflowSpillDir(px)).toBe(-1);
        // Closer to the right rim of the same bowl.
        expect(flow.overflowSpillDir((26 + 0.5) / n)).toBe(1);
    });

    it('treats a floor that seals to a gutter as crawlspace', () => {
        const occ = createEmptyOccupancy(n);
        const floor = 20;
        // Continuous shelf from play area to left gutter.
        for (let i = gutter; i <= 40; i++) stamp(occ, i, floor);
        const flow = makeFlow(occ);
        expect(flow.isCrawlspace(20, floor - 2)).toBe(true);
        expect(flow.shelfSealsToGutter(20, floor)).toBe(true);
    });

    it('does not treat a short lip or staircase as crawlspace', () => {
        const occ = createEmptyOccupancy(n);
        const floor = 20;
        // Short lip that does not reach the gutter.
        for (let i = 15; i <= 40; i++) stamp(occ, i, floor);
        const flow = makeFlow(occ);
        expect(flow.shelfSealsToGutter(20, floor)).toBe(false);
        expect(flow.isCrawlspace(20, floor - 2)).toBe(false);

        // Staircase: each tread is only a few cells wide.
        const stairs = createEmptyOccupancy(n);
        for (let s = 0; s < 10; s++) {
            stamp(stairs, 20 + s, 30 - s);
            stamp(stairs, 21 + s, 30 - s);
        }
        const stairFlow = makeFlow(stairs);
        expect(stairFlow.isCrawlspace(22, 25)).toBe(false);
    });

    it('detects a wall window (empty with solid above and below)', () => {
        const occ = createEmptyOccupancy(n);
        const wallI = gutter;
        for (let j = 20; j <= 40; j++) {
            if (j < 28 || j > 32) stamp(occ, wallI, j);
        }
        const flow = makeFlow(occ);
        expect(flow.isWallWindow(wallI, 30)).toBe(true);
        expect(flow.isWallWindow(wallI, 25)).toBe(false);
    });

    it('does not treat an open basin as a seepage pipe into the gutter', () => {
        const occ = createEmptyOccupancy(n);
        // Open basin: clear horizontal path to gutter, but no wall above/below the gap.
        const flow = makeFlow(occ);
        // Clear path exists, but no neighboring occupancy → not a seepage gap.
        expect(flow.rowClearToGutter(-1, 10, 30)).toBe(true);
        expect(flow.gapOpensToGutter(-1, 10, 30)).toBe(false);

        // Add a wall with a gap that opens left to the gutter.
        for (let j = 20; j <= 40; j++) {
            if (j < 28 || j > 32) stamp(occ, gutter + 1, j);
        }
        // Neighbor occupancy beside the clear path (yj ± 1).
        stamp(occ, gutter, 29);
        stamp(occ, gutter, 31);
        expect(flow.gapOpensToGutter(-1, gutter + 3, 30)).toBe(true);
    });
});
