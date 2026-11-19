import { describe, expect, it } from 'vitest';
import {
    toroidalDelta1D,
    toroidalCopiesInView,
    unwrapBeamEndpoint,
    unwrapNearReference,
    wrapCoordinate,
    wrapPosition,
    wrappedDelta
} from '#lib/game/simulation/toroidal.js';

describe('toroidal', () => {
    it('wraps coordinates', () => {
        expect(wrapCoordinate(6100, 6000)).toBe(100);
        expect(wrapCoordinate(-10, 6000)).toBe(5990);
    });

    it('wraps positions', () => {
        expect(wrapPosition(6100, -5, 6000, 5000)).toEqual({ x: 100, y: 4995 });
    });

    it('uses shortest wrapped delta', () => {
        const { dx, dist } = wrappedDelta(100, 100, 5900, 100, 6000, 5000);
        expect(dx).toBe(-200);
        expect(dist).toBe(200);
    });

    it('computes toroidal delta across multiple wraps', () => {
        expect(toroidalDelta1D(12000, 3000, 6000)).toBe(-3000);
        expect(toroidalDelta1D(5599, 1, 6000)).toBe(402);
    });

    it('unwraps near reference for seamless edge crossing', () => {
        expect(unwrapNearReference(1, 100, 5599, 100, 6000, 5000)).toEqual({ x: 6001, y: 100 });
        expect(unwrapNearReference(5999, 100, 5601, 100, 6000, 5000)).toEqual({ x: 5999, y: 100 });
    });

    it('unwraps beam endpoints across the seam', () => {
        const end = unwrapBeamEndpoint(5990, 100, 6010, 100, 6000, 5000);
        expect(end).toEqual({ endX: 6010, endY: 100 });
    });

    it('yields adjacent toroidal copies when a large body straddles the seam', () => {
        const worldWidth = 2000;
        const worldHeight = 1500;
        const planetX = 100;
        const planetY = 750;
        const radius = 80;
        const margin = radius + 20;
        const viewportWidth = 800;
        const viewportHeight = 600;

        const nearLeftEdge = [
            ...toroidalCopiesInView(
                planetX,
                planetY,
                worldWidth,
                worldHeight,
                -50,
                450,
                viewportWidth,
                viewportHeight,
                margin
            )
        ];
        expect(nearLeftEdge).toEqual([{ x: 100, y: 750 }]);

        const nearRightSeam = [
            ...toroidalCopiesInView(
                planetX,
                planetY,
                worldWidth,
                worldHeight,
                1300,
                450,
                viewportWidth,
                viewportHeight,
                margin
            )
        ];
        expect(nearRightSeam).toEqual([{ x: 2100, y: 750 }]);

        const unwrapFlipCamera = 1101;
        const flipped = unwrapNearReference(
            planetX,
            planetY,
            unwrapFlipCamera + viewportWidth / 2,
            750,
            worldWidth,
            worldHeight
        );
        expect(flipped.x).toBe(2100);
        const stableCopies = [
            ...toroidalCopiesInView(
                planetX,
                planetY,
                worldWidth,
                worldHeight,
                unwrapFlipCamera,
                450,
                viewportWidth,
                viewportHeight,
                margin
            )
        ];
        expect(stableCopies).toEqual([]);
    });

    it('yields copies when viewport spans more than one world width', () => {
        const worldWidth = 4000;
        const worldHeight = 3000;
        const photonX = 100;
        const photonY = 500;
        const cameraX = 4000;
        const viewportWidth = 5333;
        const viewportHeight = 4000;

        const copies = [
            ...toroidalCopiesInView(
                photonX,
                photonY,
                worldWidth,
                worldHeight,
                cameraX,
                0,
                viewportWidth,
                viewportHeight,
                20
            )
        ];

        expect(copies.some(c => c.x === 8100 && c.y === 500)).toBe(true);
        expect(copies.some(c => c.x === 100 && c.y === 500)).toBe(false);
    });
});
