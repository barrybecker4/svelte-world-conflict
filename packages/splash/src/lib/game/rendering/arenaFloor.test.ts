import { describe, expect, it } from 'vitest';
import { SPLASH_CONSTANTS } from '$lib/game/constants/gameConstants';
import { holeDrainYMax, holeFloorTopY, mpmEdgeY } from '$lib/mpm/holeMouth';
import {
    floorBand,
    fluidRenderHeight,
    holeFloorGaps,
    occupancyCellCenterY,
    soupCanvasY,
    warpSoupYForHoleDisplay
} from './arenaFloor';

describe('arenaFloor', () => {
    const n = SPLASH_CONSTANTS.GRID_N;
    const h = 800;

    it('keeps the floor at the canvas bottom (not raised)', () => {
        const { floorY, floorH } = floorBand(h, n);
        expect(floorH).toBeCloseTo(h / n, 10);
        expect(floorY + floorH).toBeCloseTo(h, 10);
    });

    it('aligns play-area soup with occupancy cell centers', () => {
        for (const j of [1, 20, n - 5]) {
            const simY = (j + 0.5) / n;
            expect(soupCanvasY(simY, h, n, false)).toBeCloseTo(occupancyCellCenterY(j, h, n), 5);
        }
    });

    it('does not stretch fluid height for the play area', () => {
        expect(fluidRenderHeight(h)).toBe(h);
    });

    it('maps the drain band across the full hole gap so soup clears before removal', () => {
        const { floorY, floorH } = floorBand(h, n);
        const floorTop = holeFloorTopY(n);
        const drainY = holeDrainYMax(n, 1 / n);
        expect(drainY).toBeLessThan(floorTop);
        expect(drainY).toBeGreaterThan(mpmEdgeY(n));
        expect(soupCanvasY(floorTop, h, n, true)).toBeCloseTo(floorY, 5);
        expect(soupCanvasY(drainY, h, n, true)).toBeCloseTo(floorY + floorH, 5);
        // Mid-gap sim Y → mid-gap pixels
        const mid = (floorTop + drainY) / 2;
        expect(soupCanvasY(mid, h, n, true)).toBeCloseTo(floorY + floorH / 2, 5);
    });

    it('does not remap non-hole soup below the floor line', () => {
        const y = mpmEdgeY(n);
        expect(soupCanvasY(y, h, n, false)).toBeCloseTo((1 - y) * h, 5);
    });

    it('warpSoupYForHoleDisplay matches soupCanvasY under linear render', () => {
        for (const inHole of [false, true]) {
            for (const simY of [0.5, 2 / n, 0.7 / n, holeDrainYMax(n, 1 / n)]) {
                const warped = warpSoupYForHoleDisplay(simY, n, inHole);
                expect((1 - warped) * h).toBeCloseTo(soupCanvasY(simY, h, n, inHole), 5);
            }
        }
    });

    it('matches drain radius for hole gaps', () => {
        const cellW = h / n;
        const holeR = SPLASH_CONSTANTS.HOLE_RADIUS_CELLS;
        const centers = [20, 60];
        const gaps = holeFloorGaps(centers, holeR, cellW);
        expect(gaps[0]).toEqual({
            left: (20 - holeR) * cellW,
            right: (20 + holeR + 1) * cellW
        });
        expect(gaps[1]!.left).toBeGreaterThan(gaps[0]!.right);
    });
});
