import { describe, expect, it } from 'vitest';
import { SplashSim } from '#lib/mpm/SplashSim.js';
import { canPaintCell, cellIndex, isHoleMouth, isInGutter } from '#lib/mpm/occupancy/index.js';
import { packSoupBase64, unpackSoupBase64 } from '#lib/mpm/pack.js';
import { SPLASH_CONSTANTS } from '#lib/game/constants/gameConstants.js';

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

    it('keeps drain throughput with emit so the floor does not flood', () => {
        const sim = new SplashSim({
            colorCount: 1,
            seed: 11,
            params: {
                maxParticles: 2500,
                emitPerColorPerSec: 70,
                drainPerColorPerSec: 70,
                spawnSpeed: 8
            }
        });
        for (let t = 0; t < 120; t++) sim.stepTick(0.1);
        // ~12s at 70/s → ~840 emitted; matching drain should leave only in-flight stream.
        expect(sim.ownDrainedByColor[0]!).toBeGreaterThan(400);
        expect(sim.count).toBeLessThan(450);
        const n = sim.params.n;
        let deepPool = 0;
        for (let p = 0; p < sim.count; p++) {
            const j = Math.floor(sim.posY[p]! * n);
            if (j >= 2 && j <= 18) deepPool++;
        }
        expect(deepPool).toBeLessThan(250);
    }, 15000);

    it('lets soup fall into a hole mouth instead of resting on an invisible floor', () => {
        const sim = new SplashSim({
            colorCount: 1,
            seed: 3,
            params: {
                maxParticles: 20,
                emitPerColorPerSec: 0,
                drainPerColorPerSec: 0,
                spawnSpeed: 8
            }
        });
        const n = sim.params.n;
        const cx = sim.holeCenters[0]!;
        sim.count = 1;
        sim.posX[0] = (cx + 0.5) / n;
        sim.posY[0] = 3.5 / n;
        sim.velX[0] = 0;
        sim.velY[0] = -20;
        sim.Jp[0] = 1;
        sim.color[0] = 0;
        sim.age[0] = 0;
        for (let t = 0; t < 40; t++) sim.stepTick(0.1);
        expect(sim.count).toBe(1);
        expect(sim.posY[0]!).toBeLessThan(1 / n);
    });

    it('draws floor pools into hole mouths instead of leaving twin puddles', () => {
        const sim = new SplashSim({
            colorCount: 1,
            seed: 11,
            params: {
                maxParticles: 400,
                emitPerColorPerSec: 70,
                drainPerColorPerSec: 70,
                dynamicViscosity: 0.6,
                spawnSpeed: 5
            }
        });
        const n = sim.params.n;
        const cx = sim.holeCenters[0]!;
        const holeR = sim.params.holeRadiusCells;
        for (let t = 0; t < 100; t++) sim.stepTick(0.1);

        let lipLeft = 0;
        let lipRight = 0;
        let inHole = 0;
        for (let p = 0; p < sim.count; p++) {
            const i = Math.floor(sim.posX[p]! * n);
            const j = Math.floor(sim.posY[p]! * n);
            if (j > 2) continue;
            const di = i - cx;
            if (di * di <= holeR * holeR) inHole++;
            else if (i < cx) lipLeft++;
            else lipRight++;
        }
        expect(lipLeft + lipRight).toBeLessThan(80);
        expect(inHole + sim.ownDrainedByColor[0]! + sim.stealByColor[0]!).toBeGreaterThan(20);
    }, 15000);

    it('keeps soup on the solid floor outside hole mouths', () => {
        const sim = new SplashSim({
            colorCount: 1,
            seed: 3,
            params: {
                maxParticles: 20,
                emitPerColorPerSec: 0,
                drainPerColorPerSec: 0,
                spawnSpeed: 8
            }
        });
        const n = sim.params.n;
        const cx = sim.holeCenters[0]!;
        const holeR = sim.params.holeRadiusCells;
        const solidI = Math.min(n - sim.params.gutterCells - 1, cx + holeR + 3);
        sim.count = 1;
        sim.posX[0] = (solidI + 0.5) / n;
        sim.posY[0] = 3.5 / n;
        sim.velX[0] = 0;
        sim.velY[0] = -20;
        sim.Jp[0] = 1;
        sim.color[0] = 0;
        sim.age[0] = 0;
        for (let t = 0; t < 40; t++) sim.stepTick(0.1);
        expect(sim.count).toBe(1);
        expect(sim.posY[0]!).toBeGreaterThanOrEqual(sim.params.boundary * 0.95);
        expect(isHoleMouth(solidI, 0, sim.holeCenters, holeR)).toBe(false);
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
        const side = SPLASH_CONSTANTS.GUTTER_CELLS;
        const top = SPLASH_CONSTANTS.TOP_GUTTER_CELLS;
        const holes = [20, 60];
        const holeR = SPLASH_CONSTANTS.HOLE_RADIUS_CELLS;
        expect(isInGutter(0, 40, n, side, top)).toBe(true);
        expect(isInGutter(40, n - 1, n, side, top)).toBe(true);
        expect(canPaintCell(40, 40, n, side, holes, holeR, 2, top)).toBe(true);
        expect(canPaintCell(20, 0, n, side, holes, holeR, 2, top)).toBe(false);
    });

    it('emits into the top gutter rather than the first paintable row', () => {
        const sim = new SplashSim({
            colorCount: 1,
            seed: 5,
            params: { maxParticles: 200, emitPerColorPerSec: 80, drainPerColorPerSec: 0 }
        });
        sim.stepTick(0.1);
        expect(sim.count).toBeGreaterThan(0);
        let minAge = Infinity;
        let yAtMin = 0;
        for (let p = 0; p < sim.count; p++) {
            if (sim.age[p]! <= minAge) {
                minAge = sim.age[p]!;
                yAtMin = sim.posY[p]!;
            }
        }
        expect(Math.floor(yAtMin * sim.params.n)).toBeGreaterThanOrEqual(sim.params.n - sim.params.topGutterCells);
    });

    it('spawns inside the visual spigot band, not the overflow channel', () => {
        const sim = new SplashSim({
            colorCount: 1,
            seed: 5,
            params: { maxParticles: 200, emitPerColorPerSec: 80, drainPerColorPerSec: 0 }
        });
        sim.stepTick(0.1);
        expect(sim.count).toBeGreaterThan(0);
        const n = sim.params.n;
        // Spigot band is the top SPIGOT_DEPTH_CELLS; allow one cell for exit jitter / short fall.
        const minJ = n - SPLASH_CONSTANTS.SPIGOT_DEPTH_CELLS - 1;
        let young = 0;
        for (let p = 0; p < sim.count; p++) {
            if (sim.age[p]! > 8) continue;
            young++;
            const j = Math.floor(sim.posY[p]! * n);
            expect(j).toBeGreaterThanOrEqual(minJ);
        }
        expect(young).toBeGreaterThan(0);
    });

    it('keeps young particles in a tight column under the spigot', () => {
        const sim = new SplashSim({
            colorCount: 1,
            seed: 13,
            params: { maxParticles: 400, emitPerColorPerSec: 80, drainPerColorPerSec: 0 }
        });
        sim.stepTick(0.1);
        sim.stepTick(0.1);
        expect(sim.count).toBeGreaterThan(5);
        const n = sim.params.n;
        const cx = (sim.holeCenters[0]! + 0.5) / n;
        let sum = 0;
        let young = 0;
        for (let p = 0; p < sim.count; p++) {
            if (sim.age[p]! > 48) continue;
            sum += Math.abs(sim.posX[p]! - cx);
            young++;
        }
        expect(young).toBeGreaterThan(5);
        expect(sum / young).toBeLessThan(0.03);
    });

    it('cannot freeze the stream by painting every legal cell around the spigot', () => {
        const sim = new SplashSim({
            colorCount: 1,
            seed: 9,
            params: {
                maxParticles: 400,
                emitPerColorPerSec: 50,
                drainPerColorPerSec: 0,
                gutterCells: SPLASH_CONSTANTS.GUTTER_CELLS,
                topGutterCells: SPLASH_CONSTANTS.TOP_GUTTER_CELLS
            }
        });
        const n = sim.params.n;
        const side = sim.params.gutterCells;
        const top = sim.params.topGutterCells;
        const holes = sim.holeCenters;
        const holeR = sim.params.holeRadiusCells;
        const half = sim.params.spigotHalfWidthCells;
        for (let j = 0; j < n; j++) {
            for (let i = 0; i < n; i++) {
                if (canPaintCell(i, j, n, side, holes, holeR, half, top)) {
                    sim.stampCell(i, j, 1);
                }
            }
        }
        for (let t = 0; t < 50; t++) sim.stepTick(0.1);
        expect(sim.count).toBeGreaterThan(10);
        const cx = (holes[0]! + 0.5) / n;
        let maxDx = 0;
        let inOccupied = 0;
        for (let p = 0; p < sim.count; p++) {
            maxDx = Math.max(maxDx, Math.abs(sim.posX[p]! - cx));
            const i = Math.floor(sim.posX[p]! * n);
            const j = Math.floor(sim.posY[p]! * n);
            if (sim.isOccupied(i, j)) inOccupied++;
        }
        // Spawn lives in the top gutter, so a legal lid cannot pin the stream to the nozzle.
        expect(inOccupied).toBe(0);
        expect(maxDx).toBeGreaterThan(0.08);
    });

    it('spills over a bowl through the top gutter', () => {
        const sim = new SplashSim({
            colorCount: 1,
            seed: 1,
            params: {
                maxParticles: 800,
                emitPerColorPerSec: 70,
                drainPerColorPerSec: 0,
                spawnSpeed: 8,
                dynamicViscosity: 0
            }
        });
        const n = sim.params.n;
        const top = sim.params.topGutterCells;
        const cx = sim.holeCenters[0]!;
        const left = cx - 18;
        const right = cx + 6;
        const floor = 55;
        const wallTop = n - top - 1;
        for (let j = floor; j <= wallTop; j++) {
            sim.stampCell(left, j, 1);
            sim.stampCell(right, j, 1);
        }
        for (let i = left; i <= right; i++) sim.stampCell(i, floor, 1);

        // Compact jets fill slower than the old wide spray; allow extra settle time.
        for (let t = 0; t < 160; t++) sim.stepTick(0.1);

        let outside = 0;
        let pastLeft = 0;
        let pastRight = 0;
        for (let p = 0; p < sim.count; p++) {
            const i = Math.floor(sim.posX[p]! * n);
            const j = Math.floor(sim.posY[p]! * n);
            const inBowl = i > left && i < right && j > floor;
            if (!inBowl && j < wallTop) outside++;
            if (i < left) pastLeft++;
            if (i > right) pastRight++;
        }
        expect(sim.count).toBeGreaterThan(100);
        expect(pastLeft).toBeGreaterThan(10);
        expect(pastRight).toBeGreaterThan(10);
        expect(outside).toBeGreaterThan(20);
    });

    it('flows down a side gutter beside a flush wall', () => {
        const sim = new SplashSim({
            colorCount: 1,
            seed: 2,
            params: {
                maxParticles: 800,
                emitPerColorPerSec: 70,
                drainPerColorPerSec: 0,
                spawnSpeed: 8,
                dynamicViscosity: 0
            }
        });
        const n = sim.params.n;
        const side = sim.params.gutterCells;
        const top = sim.params.topGutterCells;
        const cx = sim.holeCenters[0]!;
        // Wall just right of the jet so the compact stream is forced left into the gutter.
        const wallI = cx + 1;
        const floor = 55;
        const wallTop = n - top - 1;
        for (let j = floor; j <= wallTop; j++) {
            sim.stampCell(wallI, j, 1);
        }
        for (let i = side; i <= wallI; i++) sim.stampCell(i, floor, 1);

        for (let t = 0; t < 150; t++) sim.stepTick(0.1);

        let inLeftGutter = 0;
        let belowShelf = 0;
        for (let p = 0; p < sim.count; p++) {
            const i = Math.floor(sim.posX[p]! * n);
            const j = Math.floor(sim.posY[p]! * n);
            if (i < side) inLeftGutter++;
            if (i < wallI && j < floor) belowShelf++;
        }
        expect(sim.count).toBeGreaterThan(100);
        expect(inLeftGutter).toBeGreaterThan(4);
        expect(belowShelf).toBeGreaterThan(30);
    });

    it('does not collapse soup in the side-gutter floor corner', () => {
        const sim = new SplashSim({
            colorCount: 1,
            seed: 2,
            params: {
                maxParticles: 900,
                emitPerColorPerSec: 70,
                drainPerColorPerSec: 0,
                spawnSpeed: 3,
                dynamicViscosity: 0.35
            }
        });
        const n = sim.params.n;
        const side = sim.params.gutterCells;
        const top = sim.params.topGutterCells;
        const cx = sim.holeCenters[0]!;
        const wallI = cx + 1;
        const floor = 8;
        const wallTop = n - top - 1;
        for (let j = floor; j <= wallTop; j++) sim.stampCell(wallI, j, 1);
        for (let i = side; i <= wallI; i++) sim.stampCell(i, floor, 1);
        for (let t = 0; t < 100; t++) sim.stepTick(0.1);

        const xs: number[] = [];
        const ys: number[] = [];
        for (let p = 0; p < sim.count; p++) {
            const i = Math.floor(sim.posX[p]! * n);
            const j = Math.floor(sim.posY[p]! * n);
            if (i < side && j < 12) {
                xs.push(sim.posX[p]!);
                ys.push(sim.posY[p]!);
            }
        }
        expect(xs.length).toBeGreaterThan(8);
        const dists: number[] = [];
        for (let i = 0; i < xs.length; i++) {
            let best = Infinity;
            for (let j = 0; j < xs.length; j++) {
                if (i === j) continue;
                const dx = xs[i]! - xs[j]!;
                const dy = ys[i]! - ys[j]!;
                const d2 = dx * dx + dy * dy;
                if (d2 < best) best = d2;
            }
            dists.push(Math.sqrt(best));
        }
        dists.sort((a, b) => a - b);
        const median = dists[(dists.length / 2) | 0]!;
        expect(median * n).toBeGreaterThan(0.3);
    });

    it('escapes left through a gap beside the side gutter', () => {
        const sim = new SplashSim({
            colorCount: 1,
            seed: 5,
            params: {
                maxParticles: 1200,
                emitPerColorPerSec: 70,
                drainPerColorPerSec: 0,
                spawnSpeed: 3,
                dynamicViscosity: 0.35
            }
        });
        const n = sim.params.n;
        const side = sim.params.gutterCells;
        const cx = sim.holeCenters[0]!;
        const left = side + 1;
        const right = cx + 8;
        const floor = 28;
        const wallTop = floor + 26;
        const gapLo = floor + 8;
        const gapHi = gapLo + 3;
        for (let j = floor; j <= wallTop; j++) {
            if (j < gapLo || j > gapHi) sim.stampCell(left, j, 1);
            sim.stampCell(right, j, 1);
        }
        for (let i = left; i <= right; i++) sim.stampCell(i, floor, 1);
        for (let t = 0; t < 180; t++) sim.stepTick(0.1);

        let escapedLeft = 0;
        for (let p = 0; p < sim.count; p++) {
            const i = Math.floor(sim.posX[p]! * n);
            if (i < left) escapedLeft++;
        }
        expect(sim.count).toBeGreaterThan(200);
        expect(escapedLeft).toBeGreaterThan(40);
    });

    it('flows right through a thick-lipped gap beside the left gutter', () => {
        const sim = new SplashSim({
            colorCount: 1,
            seed: 5,
            params: {
                maxParticles: 1400,
                emitPerColorPerSec: 70,
                drainPerColorPerSec: 0,
                spawnSpeed: 8,
                dynamicViscosity: 0
            }
        });
        const n = sim.params.n;
        const side = sim.params.gutterCells;
        const top = sim.params.topGutterCells;
        const cx = sim.holeCenters[0]!;
        const gate = side + 1;
        const wallTop = n - top - 1;
        const funnelFloor = wallTop - 6;
        const gapLo = 32;
        const gapHi = gapLo + 5;
        for (let j = funnelFloor; j <= wallTop; j++) sim.stampCell(cx + 1, j, 1);
        for (let i = side; i <= cx + 1; i++) sim.stampCell(i, funnelFloor, 1);
        for (let j = 8; j < gapLo; j++) sim.stampCell(gate, j, 1);
        for (let j = gapHi + 1; j < funnelFloor; j++) {
            sim.stampCell(gate, j, 1);
            sim.stampCell(gate + 1, j, 1);
        }
        for (let i = gate; i <= gate + 6; i++) sim.stampCell(i, gapHi + 1, 1);

        for (let t = 0; t < 120; t++) sim.stepTick(0.1);

        let throughGap = 0;
        for (let p = 0; p < sim.count; p++) {
            const i = Math.floor(sim.posX[p]! * n);
            const j = Math.floor(sim.posY[p]! * n);
            if (i > gate && i < gate + 12 && j < funnelFloor && j >= 8) throughGap++;
        }
        expect(sim.count).toBeGreaterThan(150);
        expect(throughGap).toBeGreaterThan(25);
    });

    it('does not densify a gutter-corner pile over time', () => {
        function cornerMedian(ticks: number): number {
            const sim = new SplashSim({
                colorCount: 1,
                seed: 2,
                params: {
                    maxParticles: 1400,
                    emitPerColorPerSec: 70,
                    drainPerColorPerSec: 0,
                    spawnSpeed: 3,
                    dynamicViscosity: 0.35
                }
            });
            const n = sim.params.n;
            const side = sim.params.gutterCells;
            const top = sim.params.topGutterCells;
            const cx = sim.holeCenters[0]!;
            const wallI = cx + 1;
            const floor = 8;
            const wallTop = n - top - 1;
            for (let j = floor; j <= wallTop; j++) sim.stampCell(wallI, j, 1);
            for (let i = side; i <= wallI; i++) sim.stampCell(i, floor, 1);
            for (let t = 0; t < ticks; t++) sim.stepTick(0.1);
            const xs: number[] = [];
            const ys: number[] = [];
            for (let p = 0; p < sim.count; p++) {
                const i = Math.floor(sim.posX[p]! * n);
                const j = Math.floor(sim.posY[p]! * n);
                if (i < side && j < 20) {
                    xs.push(sim.posX[p]!);
                    ys.push(sim.posY[p]!);
                }
            }
            if (xs.length < 8) return 0;
            const dists: number[] = [];
            for (let i = 0; i < xs.length; i++) {
                let best = Infinity;
                for (let j = 0; j < xs.length; j++) {
                    if (i === j) continue;
                    const dx = xs[i]! - xs[j]!;
                    const dy = ys[i]! - ys[j]!;
                    const d2 = dx * dx + dy * dy;
                    if (d2 < best) best = d2;
                }
                dists.push(Math.sqrt(best));
            }
            dists.sort((a, b) => a - b);
            return dists[(dists.length / 2) | 0]! * n;
        }

        const late = cornerMedian(120);
        expect(late).toBeGreaterThan(0.55);
    });

    it('does not drain a painted bowl by crawling under the floor', () => {
        const sim = new SplashSim({
            colorCount: 2,
            seed: 3,
            params: {
                maxParticles: 1800,
                emitPerColorPerSec: 70,
                drainPerColorPerSec: 70,
                spawnSpeed: 3,
                dynamicViscosity: 0.35
            }
        });
        const n = sim.params.n;
        const side = sim.params.gutterCells;
        const leftCx = sim.holeCenters[0]!;
        const wallI = leftCx + 8;
        const floor = 8;
        const wallTop = floor + 22;
        for (let j = floor; j <= wallTop; j++) sim.stampCell(wallI, j, 1);
        for (let i = side; i <= wallI; i++) sim.stampCell(i, floor, 1);
        for (let t = 0; t < 100; t++) sim.stepTick(0.1);

        let underFloor = 0;
        let inWell = 0;
        for (let p = 0; p < sim.count; p++) {
            const i = Math.floor(sim.posX[p]! * n);
            const j = Math.floor(sim.posY[p]! * n);
            if (i >= side && i < wallI && j > floor && j <= wallTop) inWell++;
            if (
                i >= side &&
                i < wallI &&
                j < floor &&
                !isHoleMouth(i, j, sim.holeCenters, sim.params.holeRadiusCells)
            ) {
                underFloor++;
            }
        }
        expect(inWell).toBeGreaterThan(80);
        expect(underFloor).toBeLessThan(8);
    }, 15000);

    it('overflows a short left well instead of compacting in the corner', () => {
        const sim = new SplashSim({
            colorCount: 2,
            seed: 3,
            params: {
                maxParticles: 1800,
                emitPerColorPerSec: 70,
                drainPerColorPerSec: 70,
                spawnSpeed: 3,
                dynamicViscosity: 0.35
            }
        });
        const n = sim.params.n;
        const side = sim.params.gutterCells;
        const leftCx = sim.holeCenters[0]!;
        const wallI = leftCx + 8;
        const floor = 8;
        const wallTop = floor + 16;
        for (let j = floor; j <= wallTop; j++) sim.stampCell(wallI, j, 1);
        for (let i = side; i <= wallI; i++) sim.stampCell(i, floor, 1);
        for (let t = 0; t < 140; t++) sim.stepTick(0.1);

        let overWall = 0;
        let inWell = 0;
        for (let p = 0; p < sim.count; p++) {
            const i = Math.floor(sim.posX[p]! * n);
            const j = Math.floor(sim.posY[p]! * n);
            if (i >= side && i < wallI && j > floor && j <= wallTop) inWell++;
            if (i > wallI && j > floor && j < wallTop + 8) overWall++;
        }
        expect(inWell + overWall).toBeGreaterThan(120);
        expect(overWall).toBeGreaterThan(20);
    }, 15000);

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

    it('does not leak play-area soup through a flush left wall into the gutter', () => {
        const sim = new SplashSim({
            colorCount: 1,
            seed: 1,
            params: { maxParticles: 40, emitPerColorPerSec: 0, drainPerColorPerSec: 0 }
        });
        const n = sim.params.n;
        const side = sim.params.gutterCells;
        const top = sim.params.topGutterCells;
        for (let j = 10; j < n - top; j++) sim.stampCell(side, j, 1);

        sim.count = 8;
        for (let p = 0; p < 8; p++) {
            sim.posX[p] = (side + 3) / n;
            sim.posY[p] = (38 + p) / n;
            sim.velX[p] = -20;
            sim.velY[p] = 0;
            sim.Jp[p] = 1;
            sim.color[p] = 0;
        }
        for (let t = 0; t < 15; t++) sim.stepTick(0.1);
        expect(sim.count).toBe(8);
        for (let p = 0; p < sim.count; p++) {
            const i = Math.floor(sim.posX[p]! * n);
            expect(i).toBeGreaterThanOrEqual(side);
            expect(sim.isOccupied(i, Math.floor(sim.posY[p]! * n))).toBe(false);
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

    it('low viscosity free-fall stays a narrow column (not a bead spray)', () => {
        const sim = new SplashSim({
            colorCount: 1,
            seed: 11,
            params: {
                maxParticles: 600,
                emitPerColorPerSec: 70,
                drainPerColorPerSec: 0,
                dynamicViscosity: 0,
                spawnSpeed: 3
            }
        });
        const n = sim.params.n;
        const cx = sim.holeCenters[0]!;
        const colX = (cx + 0.5) / n;
        for (let t = 0; t < 30; t++) sim.stepTick(0.1);

        let mid = 0;
        let within2 = 0;
        let within4 = 0;
        let sumDx = 0;
        for (let p = 0; p < sim.count; p++) {
            const j = Math.floor(sim.posY[p]! * n);
            // Mid-fall band, below spigot / above floor.
            if (j < 20 || j > n - 20) continue;
            const dx = Math.abs(sim.posX[p]! - colX);
            mid++;
            sumDx += dx;
            if (dx <= 2 / n) within2++;
            if (dx <= 4 / n) within4++;
        }
        expect(mid).toBeGreaterThan(40);
        expect(within2 / mid).toBeGreaterThan(0.55);
        expect(within4 / mid).toBeGreaterThan(0.85);
        expect(sumDx / mid).toBeLessThan(3.2 / n);
    }, 15000);

    it('high viscosity piles on a ledge instead of spraying', () => {
        function ledgeStats(mu: number): { onLedge: number; pile: number; meanAbsVx: number } {
            const sim = new SplashSim({
                colorCount: 1,
                seed: 21,
                params: {
                    maxParticles: 500,
                    emitPerColorPerSec: 70,
                    drainPerColorPerSec: 0,
                    dynamicViscosity: mu,
                    spawnSpeed: 3
                }
            });
            const n = sim.params.n;
            const cx = sim.holeCenters[0]!;
            const platformJ = 48;
            for (let i = cx - 5; i <= cx + 5; i++) sim.stampCell(i, platformJ, 1);
            for (let t = 0; t < 40; t++) sim.stepTick(0.1);

            const colX = (cx + 0.5) / n;
            let pile = 0;
            let onLedge = 0;
            let sumAbsVx = 0;
            for (let p = 0; p < sim.count; p++) {
                const j = Math.floor(sim.posY[p]! * n);
                const dx = Math.abs(sim.posX[p]! - colX);
                if (j >= platformJ && j <= platformJ + 6 && dx <= 6 / n) pile++;
                if (j >= platformJ && j <= platformJ + 10) {
                    onLedge++;
                    sumAbsVx += Math.abs(sim.velX[p]!);
                }
            }
            expect(onLedge).toBeGreaterThan(20);
            return { onLedge, pile, meanAbsVx: sumAbsVx / onLedge };
        }

        const watery = ledgeStats(0);
        const syrup = ledgeStats(0.8);
        expect(syrup.onLedge).toBeGreaterThan(watery.onLedge);
        expect(syrup.pile).toBeGreaterThan(watery.pile);
        expect(syrup.meanAbsVx).toBeLessThan(watery.meanAbsVx * 0.85);
    }, 15000);

    it('low viscosity spreads instead of folding a rope on a ledge', () => {
        function streamShape(mu: number): { fold: number; spread: number } {
            const sim = new SplashSim({
                colorCount: 1,
                seed: 21,
                params: {
                    maxParticles: 500,
                    emitPerColorPerSec: 70,
                    drainPerColorPerSec: 0,
                    dynamicViscosity: mu,
                    spawnSpeed: 3
                }
            });
            const n = sim.params.n;
            const cx = sim.holeCenters[0]!;
            const platformJ = 48;
            for (let i = cx - 5; i <= cx + 5; i++) sim.stampCell(i, platformJ, 1);
            for (let t = 0; t < 35; t++) sim.stepTick(0.1);

            const colX = (cx + 0.5) / n;
            let fold = 0;
            let spreadSum = 0;
            let mid = 0;
            for (let p = 0; p < sim.count; p++) {
                const j = Math.floor(sim.posY[p]! * n);
                const dx = Math.abs(sim.posX[p]! - colX);
                // Tall narrow stack above the ledge = rope fold / snow pile.
                if (j > platformJ + 5 && j < platformJ + 18 && dx < 3 / n) fold++;
                if (j > platformJ + 4 && j < n - 10) {
                    spreadSum += dx;
                    mid++;
                }
            }
            expect(mid).toBeGreaterThan(10);
            return { fold, spread: spreadSum / mid };
        }

        const watery = streamShape(0);
        const syrup = streamShape(0.8);
        expect(watery.spread).toBeGreaterThan(syrup.spread);
    }, 15000);

    it('mid viscosity still slides down a ramp (not wet snow)', () => {
        function rampBelow(mu: number): number {
            const sim = new SplashSim({
                colorCount: 1,
                seed: 4,
                params: {
                    maxParticles: 400,
                    emitPerColorPerSec: 70,
                    drainPerColorPerSec: 0,
                    dynamicViscosity: mu,
                    spawnSpeed: 3
                }
            });
            const n = sim.params.n;
            const cx = sim.holeCenters[0]!;
            for (let s = 0; s < 22; s++) {
                const i = cx + s;
                const j = 62 - s;
                if (i >= 0 && i < n && j >= 8) sim.stampCell(i, j, 1);
            }
            for (let t = 0; t < 25; t++) sim.stepTick(0.1);
            let below = 0;
            for (let p = 0; p < sim.count; p++) {
                if (sim.posY[p]! < 0.5) below++;
            }
            return below;
        }

        const mid = rampBelow(0.35);
        const thick = rampBelow(0.8);
        expect(mid).toBeGreaterThan(30);
        expect(mid).toBeGreaterThan(thick * 1.5);
    }, 15000);

    it('keeps a low-viscosity corner pile from collapsing onto itself', () => {
        const sim = new SplashSim({
            colorCount: 1,
            seed: 3,
            params: {
                maxParticles: 800,
                emitPerColorPerSec: 0,
                drainPerColorPerSec: 0,
                dynamicViscosity: 0
            }
        });
        const n = sim.params.n;
        const side = sim.params.gutterCells;
        const wallI = 22;
        const floor = 4;
        // Seal floor to the gutter so the pile cannot crawl underneath.
        for (let j = floor; j < n - sim.params.topGutterCells; j++) sim.stampCell(wallI, j, 1);
        for (let i = side; i <= wallI; i++) sim.stampCell(i, floor, 1);
        let p = 0;
        for (let row = 0; row < 8; row++) {
            for (let col = 0; col < 10; col++) {
                sim.posX[p] = (side + 1.5 + col * 0.95) / n;
                sim.posY[p] = (floor + 1.5 + row * 0.95) / n;
                sim.velX[p] = 0;
                sim.velY[p] = 0;
                sim.Jp[p] = 1;
                sim.color[p] = 0;
                sim.age[p] = 0;
                p++;
            }
        }
        sim.count = p;
        for (let t = 0; t < 50; t++) sim.stepTick(0.1);

        const rest = sim.params.contactRestCells / n;
        const xs: number[] = [];
        const ys: number[] = [];
        for (let i = 0; i < sim.count; i++) {
            const xi = Math.floor(sim.posX[i]! * n);
            const yj = Math.floor(sim.posY[i]! * n);
            if (xi <= side || xi >= wallI || yj <= floor) continue;
            xs.push(sim.posX[i]!);
            ys.push(sim.posY[i]!);
        }
        expect(xs.length).toBeGreaterThan(40);
        const dists: number[] = [];
        for (let i = 0; i < xs.length; i++) {
            let best = Infinity;
            for (let j = 0; j < xs.length; j++) {
                if (i === j) continue;
                const dx = xs[i]! - xs[j]!;
                const dy = ys[i]! - ys[j]!;
                const d2 = dx * dx + dy * dy;
                if (d2 < best) best = d2;
            }
            dists.push(Math.sqrt(best));
        }
        dists.sort((a, b) => a - b);
        const median = dists[(dists.length / 2) | 0]!;
        const collapsed = dists.filter(d => d < rest * 0.25).length / dists.length;
        expect(median).toBeGreaterThan(rest * 0.45);
        expect(collapsed).toBeLessThan(0.15);
    });

    it('does not compact a viscous pile enough to skip overflowing a short bucket', () => {
        const sim = new SplashSim({
            colorCount: 1,
            seed: 5,
            params: {
                maxParticles: 900,
                emitPerColorPerSec: 70,
                drainPerColorPerSec: 0,
                spawnSpeed: 3,
                dynamicViscosity: 0.8
            }
        });
        const n = sim.params.n;
        const cx = sim.holeCenters[0]!;
        const left = cx - 6;
        const right = cx + 6;
        const floor = 38;
        const wallTop = floor + 20;
        for (let j = floor; j <= wallTop; j++) {
            sim.stampCell(left, j, 1);
            sim.stampCell(right, j, 1);
        }
        for (let i = left; i <= right; i++) sim.stampCell(i, floor, 1);
        for (let t = 0; t < 90; t++) sim.stepTick(0.1);

        let spilled = 0;
        const xs: number[] = [];
        const ys: number[] = [];
        for (let p = 0; p < sim.count; p++) {
            const i = Math.floor(sim.posX[p]! * n);
            const j = Math.floor(sim.posY[p]! * n);
            const inside = i > left && i < right && j > floor && j <= wallTop;
            if (!inside && j <= wallTop + 2) spilled++;
            if (inside && j < floor + 8) {
                xs.push(sim.posX[p]!);
                ys.push(sim.posY[p]!);
            }
        }
        expect(sim.count).toBeGreaterThan(200);
        expect(spilled).toBeGreaterThan(80);

        const dists: number[] = [];
        for (let i = 0; i < xs.length; i++) {
            let best = Infinity;
            for (let j = 0; j < xs.length; j++) {
                if (i === j) continue;
                const dx = xs[i]! - xs[j]!;
                const dy = ys[i]! - ys[j]!;
                const d2 = dx * dx + dy * dy;
                if (d2 < best) best = d2;
            }
            dists.push(Math.sqrt(best));
        }
        dists.sort((a, b) => a - b);
        const median = dists[(dists.length / 2) | 0]!;
        expect(median * n).toBeGreaterThan(0.8);
    }, 15000);

    it('scores steal when opponent-color soup drains through a hole', () => {
        const sim = new SplashSim({
            colorCount: 2,
            seed: 1,
            params: {
                maxParticles: 100,
                emitPerColorPerSec: 0,
                drainPerColorPerSec: 1000,
                fixedSubsteps: 1
            }
        });
        const n = sim.params.n;
        const hole0 = sim.holeCenters[0]!;
        // Plant one opponent particle (color 1) in hole 0.
        sim.count = 1;
        sim.posX[0] = (hole0 + 0.5) / n;
        sim.posY[0] = 0.42 / n;
        sim.velX[0] = 0;
        sim.velY[0] = 0;
        sim.Jp[0] = 1;
        sim.color[0] = 1;
        sim.age[0] = 0;
        sim.drainAcc[0] = 10;

        const beforeSteal = sim.stealByColor[0]!;
        const beforeOwn = sim.ownDrainedByColor[0]!;
        sim.stepTick(0.1);
        expect(sim.stealByColor[0]!).toBeGreaterThan(beforeSteal);
        expect(sim.ownDrainedByColor[0]!).toBe(beforeOwn);
    });

    it('scores own-drained when same-color soup drains through a hole', () => {
        const sim = new SplashSim({
            colorCount: 2,
            seed: 1,
            params: {
                maxParticles: 100,
                emitPerColorPerSec: 0,
                drainPerColorPerSec: 1000,
                fixedSubsteps: 1
            }
        });
        const n = sim.params.n;
        const hole0 = sim.holeCenters[0]!;
        sim.count = 1;
        sim.posX[0] = (hole0 + 0.5) / n;
        sim.posY[0] = 0.42 / n;
        sim.velX[0] = 0;
        sim.velY[0] = 0;
        sim.Jp[0] = 1;
        sim.color[0] = 0;
        sim.age[0] = 0;
        sim.drainAcc[0] = 10;

        const beforeSteal = sim.stealByColor[0]!;
        const beforeOwn = sim.ownDrainedByColor[0]!;
        sim.stepTick(0.1);
        expect(sim.ownDrainedByColor[0]!).toBeGreaterThan(beforeOwn);
        expect(sim.stealByColor[0]!).toBe(beforeSteal);
    });

    it('never emits above maxParticles', () => {
        const sim = new SplashSim({
            colorCount: 2,
            seed: 9,
            params: {
                maxParticles: 40,
                emitPerColorPerSec: 500,
                drainPerColorPerSec: 0
            }
        });
        for (let t = 0; t < 30; t++) sim.stepTick(0.1);
        expect(sim.count).toBeLessThanOrEqual(40);
    });

    it('resets non-finite particle positions instead of poisoning the grid', () => {
        const sim = new SplashSim({
            colorCount: 1,
            seed: 2,
            params: {
                maxParticles: 50,
                emitPerColorPerSec: 0,
                drainPerColorPerSec: 0,
                fixedSubsteps: 1
            }
        });
        sim.count = 1;
        sim.posX[0] = Number.NaN;
        sim.posY[0] = 0.5;
        sim.velX[0] = 0;
        sim.velY[0] = 0;
        sim.Jp[0] = 1;
        sim.color[0] = 0;
        sim.stepTick(0.1);
        expect(Number.isFinite(sim.posX[0]!)).toBe(true);
        expect(Number.isFinite(sim.posY[0]!)).toBe(true);
        expect(Number.isFinite(sim.gridVx[0]!)).toBe(true);
    });

    it('does not blow a free stream away from occupancy across a gap', () => {
        function meanDxCells(stamp: (sim: SplashSim, cx: number, n: number) => void): number {
            const sim = new SplashSim({
                colorCount: 1,
                seed: 21,
                params: {
                    maxParticles: 400,
                    emitPerColorPerSec: 70,
                    drainPerColorPerSec: 0,
                    spawnSpeed: 3,
                    dynamicViscosity: 0.35
                }
            });
            const n = sim.params.n;
            const cx = sim.holeCenters[0]!;
            stamp(sim, cx, n);
            for (let t = 0; t < 18; t++) sim.stepTick(0.1);
            const colX = (cx + 0.5) / n;
            let dx = 0;
            let count = 0;
            for (let p = 0; p < sim.count; p++) {
                const y = sim.posY[p]!;
                if (y > 0.92 || y < 0.45) continue;
                dx += sim.posX[p]! - colX;
                count++;
            }
            return count ? (dx / count) * n : 0;
        }

        const none = meanDxCells(() => {});
        const wallRight = meanDxCells((sim, cx, n) => {
            for (let j = 8; j < n - 4; j++) sim.stampCell(cx + 2, j, 1);
        });
        const stairsRight = meanDxCells((sim, cx, n) => {
            for (let s = 0; s < 24; s++) {
                const i = cx + 2 + s;
                const j = n - 5 - s;
                if (i >= 0 && i < n && j >= 8) sim.stampCell(i, j, 1);
            }
        });
        const wallLeft = meanDxCells((sim, cx, n) => {
            for (let j = 8; j < n - 4; j++) sim.stampCell(cx - 2, j, 1);
        });

        expect(Math.abs(wallRight - none)).toBeLessThan(1.25);
        expect(Math.abs(stairsRight - none)).toBeLessThan(1.25);
        expect(Math.abs(wallLeft - none)).toBeLessThan(1.25);
    });

    it('separates coincident particles via contact rest spacing', () => {
        const sim = new SplashSim({
            colorCount: 1,
            seed: 4,
            params: {
                maxParticles: 20,
                emitPerColorPerSec: 0,
                drainPerColorPerSec: 0,
                fixedSubsteps: 1,
                contactRestCells: 1,
                contactStiffness: 0.55,
                gravity: 0
            }
        });
        const n = sim.params.n;
        const x = 0.5;
        const y = 0.5;
        sim.count = 2;
        for (let p = 0; p < 2; p++) {
            sim.posX[p] = x;
            sim.posY[p] = y;
            sim.velX[p] = 0;
            sim.velY[p] = 0;
            sim.Jp[p] = 1;
            sim.C00[p] = 0;
            sim.C01[p] = 0;
            sim.C10[p] = 0;
            sim.C11[p] = 0;
            sim.color[p] = 0;
            sim.age[p] = 0;
        }
        sim.stepTick(0.1);
        const dx = sim.posX[0]! - sim.posX[1]!;
        const dy = sim.posY[0]! - sim.posY[1]!;
        const dist = Math.hypot(dx, dy);
        expect(dist * n).toBeGreaterThan(0.3);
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
