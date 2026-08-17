import { describe, expect, it } from 'vitest';
import { SplashSim } from '$lib/mpm/SplashSim';
import { canPaintCell, cellIndex, isInGutter } from '$lib/mpm/occupancy';
import { packSoupBase64, unpackSoupBase64 } from '$lib/mpm/pack';
import { SPLASH_CONSTANTS } from '$lib/game/constants/gameConstants';

describe('SplashSim', () => {
    it('emits particles and stays under the cap', () => {
        const sim = new SplashSim({
            colorCount: 2,
            seed: 42,
            params: { maxParticles: 500, emitPerColorPerSec: 40, drainPerColorPerSec: 40 }
        });
        for (let i = 0; i < 30; i++) {
            sim.stepTick(0.1);
        }
        expect(sim.count).toBeGreaterThan(10);
        expect(sim.count).toBeLessThanOrEqual(500);
    });

    it('drains own color into matching hole without steal', () => {
        const sim = new SplashSim({
            colorCount: 2,
            seed: 7,
            params: { maxParticles: 800, emitPerColorPerSec: 30, drainPerColorPerSec: 40 }
        });
        for (let i = 0; i < 100; i++) {
            sim.stepTick(0.1);
        }
        const own = sim.ownDrainedByColor.reduce((a, b) => a + b, 0);
        const steal = sim.stealByColor.reduce((a, b) => a + b, 0);
        expect(own).toBeGreaterThan(0);
        expect(steal).toBeLessThanOrEqual(own);
    });

    it('keeps mid-air streams coherent (no explosion)', () => {
        const sim = new SplashSim({
            colorCount: 2,
            seed: 11,
            params: { maxParticles: 2000 }
        });
        for (let i = 0; i < 80; i++) {
            sim.stepTick(0.1);
        }
        // Particles between y=0.25 and 0.75 should stay near their column
        const spreads: number[] = [0, 0];
        const counts: number[] = [0, 0];
        for (let p = 0; p < sim.count; p++) {
            const y = sim.posY[p]!;
            if (y < 0.25 || y > 0.75) continue;
            const c = sim.color[p]!;
            const cx = (sim.holeCenters[c]! + 0.5) / sim.params.n;
            spreads[c]! += Math.abs(sim.posX[p]! - cx);
            counts[c]!++;
        }
        for (let c = 0; c < 2; c++) {
            expect(counts[c]!).toBeGreaterThan(5);
            const meanAbs = spreads[c]! / counts[c]!;
            expect(meanAbs).toBeLessThan(0.08);
        }
    });

    it('rejects paint in gutters and allows interior', () => {
        const n = SPLASH_CONSTANTS.GRID_N;
        const gutter = SPLASH_CONSTANTS.GUTTER_CELLS;
        const holes = [20, 60];
        const holeR = SPLASH_CONSTANTS.HOLE_RADIUS_CELLS;
        expect(isInGutter(0, 40, n, gutter)).toBe(true);
        expect(isInGutter(40, n - 1, n, gutter)).toBe(true);
        expect(canPaintCell(40, 40, n, gutter, holes, holeR)).toBe(true);
        expect(canPaintCell(20, 0, n, gutter, holes, holeR)).toBe(false);
    });

    it('occupancy blocks particles from entering solid cells', () => {
        const sim = new SplashSim({
            colorCount: 1,
            seed: 3,
            params: { maxParticles: 200, emitPerColorPerSec: 20, drainPerColorPerSec: 5 }
        });
        const n = sim.params.n;
        for (let i = SPLASH_CONSTANTS.GUTTER_CELLS; i < n - SPLASH_CONSTANTS.GUTTER_CELLS; i++) {
            sim.stampCell(i, 40, 1);
        }
        for (let t = 0; t < 40; t++) sim.stepTick(0.1);
        expect(sim.count).toBeGreaterThan(0);
        for (let p = 0; p < sim.count; p++) {
            const i = Math.floor(sim.posX[p]! * n);
            const j = Math.floor(sim.posY[p]! * n);
            if (!Number.isFinite(sim.posX[p]!)) continue;
            expect(sim.isOccupied(i, j)).toBe(false);
        }
    });

    it('packs and unpacks particle soup', () => {
        const x = new Float32Array([0.1, 0.5, 0.9]);
        const y = new Float32Array([0.2, 0.4, 0.8]);
        const color = new Uint8Array([0, 1, 2]);
        const b64 = packSoupBase64(3, x, y, color);
        const out = unpackSoupBase64(b64);
        expect(out.count).toBe(3);
        expect(out.color[1]).toBe(1);
        expect(out.x[0]!).toBeCloseTo(0.1, 2);
    });
});

describe('paint cells', () => {
    it('cellIndex is invertible with n', () => {
        const n = 80;
        const flat = cellIndex(12, 34, n);
        expect(flat % n).toBe(12);
        expect((flat / n) | 0).toBe(34);
    });
});
