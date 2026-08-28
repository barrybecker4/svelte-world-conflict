import { describe, expect, it } from 'vitest';
import {
    applyHoleMouthFall,
    applyHoleMouthInflow,
    holeDrainYMax,
    holeFloorTopY,
    holeWarpStartY,
    isHoleColumnX,
    isOverHoleGap,
    mpmEdgeY,
    soupCanvasY,
    warpSoupYForHoleDisplay
} from './holeMouth';

describe('holeMouth', () => {
    const n = 80;
    const centers = [40];
    const holeR = 4;

    it('pulls floor soup toward the hole center from the solid lip', () => {
        const cx = 40;
        const leftX = (cx - holeR - 1 + 0.5) / n;
        const rightX = (cx + holeR + 1 + 0.5) / n;
        const floorY = 1.5 / n;
        expect(isHoleColumnX(leftX, n, centers, holeR)).toBe(false);
        expect(applyHoleMouthInflow(leftX, floorY, 0, n, centers, holeR)).toBeGreaterThan(0);
        expect(applyHoleMouthInflow(rightX, floorY, 0, n, centers, holeR)).toBeLessThan(0);
    });

    it('does not pull soup that is already in the hole column', () => {
        const inHoleX = (40 + 0.5) / n;
        expect(applyHoleMouthInflow(inHoleX, 1.5 / n, -2, n, centers, holeR)).toBe(-2);
    });

    it('damps horizontal skim when over the gap near the floor', () => {
        const overGapX = (40 + 0.5) / n;
        const floorY = 1.5 / n;
        const { vx, vy } = applyHoleMouthFall(overGapX, floorY, 8, -1, n, centers, holeR);
        expect(vx).toBeLessThan(4);
        expect(vy).toBeLessThanOrEqual(-14);
    });

    it('isOverHoleGap is true above the gap center', () => {
        expect(isOverHoleGap((40 + 0.5) / n, n, centers, holeR)).toBe(true);
        expect(isOverHoleGap((40 - holeR - 2 + 0.5) / n, n, centers, holeR)).toBe(false);
    });

    it('display warp is linear above warp start and clears the gap at drain Y', () => {
        const h = 800;
        const warpStart = holeWarpStartY(n);
        const drainY = holeDrainYMax(n, 1 / n);
        expect(drainY).toBeLessThan(holeFloorTopY(n));
        expect(drainY).toBeGreaterThan(mpmEdgeY(n));
        expect(soupCanvasY(warpStart, h, n, true)).toBeCloseTo((1 - warpStart) * h, 5);
        expect(soupCanvasY(drainY, h, n, true)).toBeCloseTo(h, 5);
        expect(soupCanvasY(0.5, h, n, false)).toBeCloseTo((1 - 0.5) * h, 5);
        expect(warpSoupYForHoleDisplay(drainY, n, true)).toBeCloseTo(0, 5);
    });
});
