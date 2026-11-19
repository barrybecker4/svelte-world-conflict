import { describe, expect, it } from 'vitest';
import { collideParticleWithOccupancy } from '#lib/mpm/occupancy/collide.js';
import {
    cellIndex,
    createEmptyOccupancy,
    holeCentersForColors,
    OccupancyFlow
} from '#lib/mpm/occupancy/index.js';

const n = 80;
const gutter = 2;
const top = 4;

function makeSoa(x: number, y: number, vx: number, vy: number) {
    return {
        count: 1,
        posX: new Float32Array([x]),
        posY: new Float32Array([y]),
        velX: new Float32Array([vx]),
        velY: new Float32Array([vy])
    };
}

describe('collideParticleWithOccupancy', () => {
    it('does not teleport play-area soup through a flush left wall into the gutter', () => {
        const occ = createEmptyOccupancy(n);
        for (let j = 10; j < n - top; j++) occ[cellIndex(gutter, j, n)] = 1;
        const flow = new OccupancyFlow(
            occ,
            { n, gutterCells: gutter, topGutterCells: top, holeRadiusCells: 4 },
            holeCentersForColors(1, n, gutter)
        );
        const px = (gutter + 1.2) / n;
        const py = 40.5 / n;
        const soa = makeSoa(px, py, -40, 0);
        collideParticleWithOccupancy(
            soa,
            0,
            flow,
            { n, gutterCells: gutter, topGutterCells: top },
            px,
            py,
            soa.velX[0]!,
            soa.velY[0]!,
            1.5e-4,
            0,
            () => 0.5
        );
        expect(soa.posX[0]!).toBeGreaterThanOrEqual(gutter / n);
        expect(flow.isOccupied(Math.floor(soa.posX[0]! * n), Math.floor(soa.posY[0]! * n))).toBe(
            false
        );
    });

    it('keeps gutter soup on the gutter side of a flush left wall', () => {
        const occ = createEmptyOccupancy(n);
        for (let j = 10; j < n - top; j++) occ[cellIndex(gutter, j, n)] = 1;
        const flow = new OccupancyFlow(
            occ,
            { n, gutterCells: gutter, topGutterCells: top, holeRadiusCells: 4 },
            holeCentersForColors(1, n, gutter)
        );
        const px = (gutter - 0.6) / n;
        const py = 40.5 / n;
        const soa = makeSoa(px, py, 40, 0);
        collideParticleWithOccupancy(
            soa,
            0,
            flow,
            { n, gutterCells: gutter, topGutterCells: top },
            px,
            py,
            soa.velX[0]!,
            soa.velY[0]!,
            1.5e-4,
            0,
            () => 0.5
        );
        expect(soa.posX[0]!).toBeLessThan(gutter / n);
    });

    it('reports floor impact when soup hits a solid top face', () => {
        const occ = createEmptyOccupancy(n);
        for (let i = gutter; i < n - gutter; i++) occ[cellIndex(i, 20, n)] = 1;
        const flow = new OccupancyFlow(
            occ,
            { n, gutterCells: gutter, topGutterCells: top, holeRadiusCells: 4 },
            holeCentersForColors(1, n, gutter)
        );
        const px = 40.5 / n;
        const py = 21.05 / n;
        const soa = makeSoa(px, py, 0, -40);
        const impact = collideParticleWithOccupancy(
            soa,
            0,
            flow,
            { n, gutterCells: gutter, topGutterCells: top },
            px,
            py,
            soa.velX[0]!,
            soa.velY[0]!,
            1.5e-4,
            0,
            () => 0.5
        );
        expect(impact).toBeGreaterThan(30);
    });
});
