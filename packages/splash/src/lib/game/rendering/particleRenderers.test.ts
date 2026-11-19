import { describe, expect, it } from 'vitest';
import { SPLASH_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { floorBand, warpSoupYForHoleDisplay } from '#lib/game/rendering/arenaFloor.js';
import { DEFAULT_SPLASH_SIM_PARAMS } from '#lib/mpm/SplashSim.js';
import { holeFloorTopY } from '#lib/mpm/holeMouth.js';
import { holeCentersForColors } from '#lib/mpm/occupancy/index.js';
import {
    createRenderBuffers,
    depositColoredKernels,
    fillSplatImageData,
    parseCssColor,
    splatRadiusForCanvas,
    SPLAT_THRESHOLD
} from './particleRenderers';

const BLUE = { r: 81, g: 184, b: 255 };

describe('particleRenderers', () => {
    it('parses hex colors', () => {
        expect(parseCssColor('#51B8FF')).toEqual(BLUE);
        expect(parseCssColor('#fff')).toEqual({ r: 255, g: 255, b: 255 });
        expect(() => parseCssColor('nope')).toThrow(/Invalid CSS color/);
    });

    it('splats a quadratic kernel and thresholds density', () => {
        const width = 32;
        const height = 32;
        const buf = createRenderBuffers(width, height);
        depositColoredKernels(
            buf.density,
            buf.colorR,
            buf.colorG,
            buf.colorB,
            { count: 1, x: [0.5], y: [0.5], color: [0] },
            [BLUE],
            width,
            height,
            7
        );

        const cx = 16;
        const cy = 16;
        const center = buf.density[cy * width + cx]!;
        expect(center).toBeGreaterThan(SPLAT_THRESHOLD);
        expect(buf.density[0]!).toBe(0);

        const data = new Uint8ClampedArray(width * height * 4);
        fillSplatImageData(data, buf.density, buf.colorR, buf.colorG, buf.colorB, {
            r: 1,
            g: 2,
            b: 3
        });
        const o = (cy * width + cx) * 4;
        expect(data[o]).toBe(BLUE.r);
        expect(data[o + 1]).toBe(BLUE.g);
        expect(data[o + 2]).toBe(BLUE.b);
        expect(data[o + 3]).toBe(255);
        expect(data[0]).toBe(1);
        expect(data[1]).toBe(2);
        expect(data[2]).toBe(3);
    });

    it('fills the gap between rest-spaced particles on a large canvas', () => {
        const width = 800;
        const height = 800;
        const radius = splatRadiusForCanvas(width, height);
        expect(radius).toBeGreaterThan(12);

        const rest = DEFAULT_SPLASH_SIM_PARAMS.contactRestCells / SPLASH_CONSTANTS.GRID_N;
        const buf = createRenderBuffers(width, height);
        depositColoredKernels(
            buf.density,
            buf.colorR,
            buf.colorG,
            buf.colorB,
            { count: 2, x: [0.5, 0.5 + rest], y: [0.5, 0.5], color: [0, 0] },
            [BLUE],
            width,
            height,
            radius
        );

        const midX = Math.round((0.5 + rest / 2) * width);
        const midY = Math.round(0.5 * height);
        const mid = buf.density[midY * width + midX]!;
        expect(mid).toBeGreaterThan(SPLAT_THRESHOLD);

        const data = new Uint8ClampedArray(width * height * 4);
        fillSplatImageData(data, buf.density, buf.colorR, buf.colorG, buf.colorB);
        const o = (midY * width + midX) * 4;
        expect(data[o]).toBe(BLUE.r);
        expect(data[o + 3]).toBe(255);
    });

    it('paints hole-gap pixels for soup sitting on the floor line over a drain', () => {
        const n = SPLASH_CONSTANTS.GRID_N;
        const width = 800;
        const height = 800;
        const holeR = SPLASH_CONSTANTS.HOLE_RADIUS_CELLS;
        const centers = holeCentersForColors(2, n, SPLASH_CONSTANTS.GUTTER_CELLS);
        const cx = centers[0]!;
        const x = (cx + 0.5) / n;
        const simY = holeFloorTopY(n);
        const displayY = warpSoupYForHoleDisplay(simY, n, true);
        const { floorY, floorH } = floorBand(height, n);
        const cellW = width / n;
        const gapLeft = (cx - holeR) * cellW;
        const gapRight = (cx + holeR + 1) * cellW;
        const midX = Math.floor((gapLeft + gapRight) / 2);
        const midY = Math.floor(floorY + floorH * 0.55);

        const buf = createRenderBuffers(width, height);
        depositColoredKernels(
            buf.density,
            buf.colorR,
            buf.colorG,
            buf.colorB,
            {
                count: 1,
                x: [x],
                y: [displayY],
                color: [0],
                occlusionY: [simY]
            },
            [BLUE],
            width,
            height,
            splatRadiusForCanvas(width, height, n),
            null,
            n
        );

        expect(buf.density[midY * width + midX]!).toBeGreaterThan(SPLAT_THRESHOLD);
    });

    it('does not splat through a one-cell diagonal wall', () => {
        const n = SPLASH_CONSTANTS.GRID_N;
        const width = 800;
        const height = 800;
        const radius = splatRadiusForCanvas(width, height);
        const occ = new Uint8Array(n * n);
        for (let i = 20; i <= 50; i++) occ[i + (60 - i) * n] = 1;

        const wallI = 40;
        const wallJ = 20;
        const buf = createRenderBuffers(width, height);
        depositColoredKernels(
            buf.density,
            buf.colorR,
            buf.colorG,
            buf.colorB,
            {
                count: 1,
                x: [(wallI + 0.5) / n],
                y: [(wallJ + 1.1) / n],
                color: [0]
            },
            [BLUE],
            width,
            height,
            radius,
            occ,
            n
        );

        const cell = width / n;
        let visUnder = 0;
        let visAbove = 0;
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                if (buf.density[y * width + x]! < SPLAT_THRESHOLD) continue;
                const i = Math.floor(x / cell);
                const j = Math.floor((1 - (y + 0.5) / height) * n);
                if (occ[i + j * n]) continue;
                if (j < 60 - i) visUnder++;
                else visAbove++;
            }
        }
        expect(visAbove).toBeGreaterThan(50);
        expect(visUnder).toBe(0);
    });
});
