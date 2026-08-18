/**
 * Typed-array MLS-MPM water sim for Splash.
 * Core loop ported from mls-mpm.js (MIT — see LICENSE.notice.ts).
 * Extensions: occupancy slip walls, multi-spigot emit, hole drains, particle cap.
 */

import { clampJ, taitPressure, taitWaveSpeed } from './math';
import {
    cellIndex,
    createEmptyOccupancy,
    isHoleMouth,
    packOccupancyBase64,
    unpackOccupancyBase64
} from './occupancy';
import { packSoupBase64, unpackSoupBase64 } from './pack';

export interface SplashSimParams {
    n: number;
    maxParticles: number;
    particleMass: number;
    vol: number;
    gravity: number;
    dt: number;
    fixedSubsteps: number;
    cfl: number;
    boundary: number;
    density0: number;
    bulkModulus: number;
    dynamicViscosity: number;
    gamma: number;
    minJ: number;
    maxJ: number;
    gutterCells: number;
    topGutterCells: number;
    holeRadiusCells: number;
    /** Half-width of spigot mouth in grid cells (full width ≈ 2*w+1). */
    spigotHalfWidthCells: number;
    /** Downward spawn speed (unit-square / sim-second). */
    spawnSpeed: number;
    /** Cap |Tait pressure| so floor pile-up cannot explode the stream. */
    maxPressure: number;
    /**
     * Particle-particle rest spacing in grid cells. This is the incompressible
     * volume: Jp-based Tait pressure cannot see packing density. 0 disables contact.
     */
    contactRestCells: number;
    /** Jacobi fraction of overlap removed each substep (0–1). */
    contactStiffness: number;
    emitPerColorPerSec: number;
    drainPerColorPerSec: number;
}

export const DEFAULT_SPLASH_SIM_PARAMS: SplashSimParams = {
    n: 80,
    maxParticles: 3500,
    particleMass: 1,
    vol: 1,
    gravity: -120,
    /** Small dt keeps MLS-MPM stable; substeps set wall-clock fall rate. */
    dt: 1.5e-4,
    fixedSubsteps: 48,
    cfl: 0.35,
    /** Outer slip layer; keep thinner than side gutters so they stay usable. */
    boundary: 0.0125,
    density0: 1000,
    /** Soft EOS — high bulk modulus + floor compression was blowing particles apart. */
    bulkModulus: 80,
    /** 0 = watery splash; 0.8 = syrup/toothpaste (PIC + occupancy stick). */
    dynamicViscosity: 0.35,
    gamma: 7,
    minJ: 0.7,
    maxJ: 1.3,
    gutterCells: 2,
    topGutterCells: 4,
    holeRadiusCells: 4,
    spigotHalfWidthCells: 2,
    spawnSpeed: 3,
    maxPressure: 400,
    /** ~1 cell so settled piles occupy volume and overflow instead of compacting. */
    contactRestCells: 1,
    contactStiffness: 0.55,
    emitPerColorPerSec: 70,
    drainPerColorPerSec: 70
};

export interface DrainEvent {
    holeColor: number;
    particleColor: number;
}

export interface SplashSimSnapshot {
    occupancyB64: string;
    soupB64: string;
    particleCount: number;
    stealByColor: number[];
    ownDrainedByColor: number[];
    emitAcc: number[];
    drainAcc: number[];
    rngState: number;
    tick: number;
}

export class SplashSim {
    readonly params: SplashSimParams;
    readonly occupancy: Uint8Array;

    count = 0;
    tick = 0;
    rngState: number;

    posX: Float32Array;
    posY: Float32Array;
    velX: Float32Array;
    velY: Float32Array;
    /** Volume ratio Jp (water tracks isotropic F via Jp). */
    Jp: Float32Array;
    C00: Float32Array;
    C01: Float32Array;
    C10: Float32Array;
    C11: Float32Array;
    color: Uint8Array;
    age: Uint32Array;

    /** Grid SoA: vx, vy, mass per node. Length (n+1)^2 */
    gridVx: Float32Array;
    gridVy: Float32Array;
    gridMass: Float32Array;

    holeCenters: number[];
    colorCount: number;

    stealByColor: number[];
    ownDrainedByColor: number[];
    emitAcc: number[];
    drainAcc: number[];

    private lastDrains: DrainEvent[] = [];

    /** Spatial-hash heads for particle contact (length n²). */
    private contactHead: Int32Array;
    private contactNext: Int32Array;
    private contactDx: Float32Array;
    private contactDy: Float32Array;
    private leftWindowRow: Uint8Array;
    private rightWindowRow: Uint8Array;

    constructor(opts: { colorCount: number; seed?: number; params?: Partial<SplashSimParams> }) {
        this.params = { ...DEFAULT_SPLASH_SIM_PARAMS, ...opts.params };
        if (opts.params?.boundary === undefined) {
            this.params.boundary = 1 / this.params.n;
        }
        const { n, maxParticles } = this.params;
        this.colorCount = opts.colorCount;
        this.rngState = opts.seed ?? 1;
        this.occupancy = createEmptyOccupancy(n);

        this.posX = new Float32Array(maxParticles);
        this.posY = new Float32Array(maxParticles);
        this.velX = new Float32Array(maxParticles);
        this.velY = new Float32Array(maxParticles);
        this.Jp = new Float32Array(maxParticles);
        this.C00 = new Float32Array(maxParticles);
        this.C01 = new Float32Array(maxParticles);
        this.C10 = new Float32Array(maxParticles);
        this.C11 = new Float32Array(maxParticles);
        this.color = new Uint8Array(maxParticles);
        this.age = new Uint32Array(maxParticles);

        const nodes = (n + 1) * (n + 1);
        this.gridVx = new Float32Array(nodes);
        this.gridVy = new Float32Array(nodes);
        this.gridMass = new Float32Array(nodes);

        this.contactHead = new Int32Array(n * n);
        this.contactNext = new Int32Array(maxParticles);
        this.contactDx = new Float32Array(maxParticles);
        this.contactDy = new Float32Array(maxParticles);
        this.leftWindowRow = new Uint8Array(n);
        this.rightWindowRow = new Uint8Array(n);

        this.holeCenters = [];
        this.stealByColor = Array.from({ length: opts.colorCount }, () => 0);
        this.ownDrainedByColor = Array.from({ length: opts.colorCount }, () => 0);
        this.emitAcc = Array.from({ length: opts.colorCount }, () => 0);
        this.drainAcc = Array.from({ length: opts.colorCount }, () => 0);
        this.layoutSpigotsAndHoles();
    }

    layoutSpigotsAndHoles(): void {
        const { n, gutterCells } = this.params;
        const usable = n - 2 * gutterCells;
        this.holeCenters = [];
        for (let c = 0; c < this.colorCount; c++) {
            const t = (c + 0.5) / this.colorCount;
            const i = Math.round(gutterCells + t * usable);
            this.holeCenters.push(Math.max(gutterCells, Math.min(n - 1 - gutterCells, i)));
        }
    }

    /** Mulberry32 */
    nextRandom(): number {
        let t = (this.rngState += 0x6d2b79f5);
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }

    stampCell(i: number, j: number, value: 0 | 1): void {
        const { n } = this.params;
        if (i < 0 || j < 0 || i >= n || j >= n) return;
        this.occupancy[cellIndex(i, j, n)] = value;
    }

    isOccupied(i: number, j: number): boolean {
        const { n } = this.params;
        if (i < 0 || j < 0 || i >= n || j >= n) return false;
        return this.occupancy[cellIndex(i, j, n)] === 1;
    }

    /**
     * Spill toward the nearer outside of the local basin at the brim row.
     * Arena-center is wrong: a bowl on the left would send every drop left.
     */
    private overflowSpillDir(px: number): number {
        const n = this.params.n;
        const brimJ = n - this.params.topGutterCells - 1;
        if (brimJ < 0) return 0;
        const xi = Math.min(n - 1, Math.max(0, Math.floor(px * n)));
        const maxScan = 48;

        if (this.isOccupied(xi, brimJ)) {
            let wallL = xi;
            let wallR = xi;
            while (wallL > 0 && this.isOccupied(wallL - 1, brimJ)) wallL--;
            while (wallR < n - 1 && this.isOccupied(wallR + 1, brimJ)) wallR++;
            const gutter = this.params.gutterCells;
            if (wallL <= gutter) return -1;
            if (wallR >= n - 1 - gutter) return 1;
            let leftPartner = -1;
            let rightPartner = -1;
            for (let i = wallL - 1, d = 0; i >= 0 && d < maxScan; i--, d++) {
                if (this.isOccupied(i, brimJ)) {
                    leftPartner = i;
                    break;
                }
            }
            for (let i = wallR + 1, d = 0; i < n && d < maxScan; i++, d++) {
                if (this.isOccupied(i, brimJ)) {
                    rightPartner = i;
                    break;
                }
            }
            if (rightPartner >= 0 && leftPartner < 0) return -1;
            if (leftPartner >= 0 && rightPartner < 0) return 1;
            if (leftPartner >= 0 && rightPartner >= 0) {
                return xi < (leftPartner + rightPartner) / 2 ? -1 : 1;
            }
            return xi < (wallL + wallR) / 2 ? -1 : 1;
        }

        let leftRim = -1;
        let rightRim = -1;
        for (let i = xi - 1, d = 0; i >= 0 && d < maxScan; i--, d++) {
            if (this.isOccupied(i, brimJ)) {
                leftRim = i;
                break;
            }
        }
        for (let i = xi + 1, d = 0; i < n && d < maxScan; i++, d++) {
            if (this.isOccupied(i, brimJ)) {
                rightRim = i;
                break;
            }
        }
        if (leftRim >= 0 && rightRim >= 0) {
            return xi < (leftRim + rightRim) / 2 ? -1 : 1;
        }
        const gutter = this.params.gutterCells;
        if (leftRim >= 0 && leftRim <= gutter) return -1;
        if (rightRim >= 0 && rightRim >= n - 1 - gutter) return 1;
        if (leftRim >= 0) return 1;
        if (rightRim >= 0) return -1;
        return 0;
    }

    /** True when occupancy does not block a horizontal path into the left gutter. */
    private rowClearToLeftGutter(xi: number, yj: number): boolean {
        const side = this.params.gutterCells;
        for (let i = xi - 1; i >= side; i--) {
            if (this.isOccupied(i, yj)) return false;
        }
        return xi > 0;
    }

    /** True when occupancy does not block a horizontal path into the right gutter. */
    private rowClearToRightGutter(xi: number, yj: number): boolean {
        const n = this.params.n;
        const side = this.params.gutterCells;
        for (let i = xi + 1; i <= n - 1 - side; i++) {
            if (this.isOccupied(i, yj)) return false;
        }
        return xi < n - 1;
    }

    /** Empty cell under a floor that seals to a gutter — not a window or a short lip. */
    private isCrawlspace(i: number, j: number): boolean {
        const n = this.params.n;
        const side = this.params.gutterCells;
        if (i < side || i >= n - side) return false;
        if (this.isOccupied(i, j)) return false;
        if (isHoleMouth(i, j, this.holeCenters, this.params.holeRadiusCells, n)) return false;
        const maxK = Math.min(n - 1, j + 12);
        for (let k = j + 1; k <= maxK; k++) {
            if (!this.isOccupied(i, k)) continue;
            if (!this.shelfSealsToGutter(i, k)) continue;
            const minB = Math.max(0, j - 16);
            for (let b = j - 1; b >= minB; b--) {
                if (this.isOccupied(i, b)) return false;
            }
            return true;
        }
        return false;
    }

    /** True when occupancy at (i,k) is a continuous floor out to the nearer gutter. */
    private shelfSealsToGutter(i: number, k: number): boolean {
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
    private isWallWindow(i: number, j: number): boolean {
        const n = this.params.n;
        if (i < 0 || i >= n || this.isOccupied(i, j)) return false;
        let above = false;
        let below = false;
        const maxK = Math.min(n - 1, j + 8);
        for (let k = j + 1; k <= maxK; k++) {
            if (this.isOccupied(i, k)) {
                above = true;
                break;
            }
        }
        const minK = Math.max(0, j - 8);
        for (let k = j - 1; k >= minK; k--) {
            if (this.isOccupied(i, k)) {
                below = true;
                break;
            }
        }
        return above && below;
    }

    private sampleGridMass(i: number, j: number): number {
        const n = this.params.n;
        const ii = Math.min(n, Math.max(0, i));
        const jj = Math.min(n, Math.max(0, j));
        return this.gridMass[this.gridIndex(ii, jj)] ?? 0;
    }

    private refreshWindowRows(): void {
        const n = this.params.n;
        const side = this.params.gutterCells;
        this.leftWindowRow.fill(0);
        this.rightWindowRow.fill(0);
        for (let j = 11; j < n - this.params.topGutterCells; j++) {
            if (this.isWallWindow(side, j) || this.isWallWindow(side + 1, j)) this.leftWindowRow[j] = 1;
            if (this.isWallWindow(n - 1 - side, j) || this.isWallWindow(n - 2 - side, j)) {
                this.rightWindowRow[j] = 1;
            }
        }
    }
    private windowDensityBoost(
        xi: number,
        yj: number,
        vx: number,
        vy: number,
        n: number,
        sideGutter: number
    ): { vx: number; vy: number } {
        const leftWindow = this.leftWindowRow[yj] === 1;
        const rightWindow = this.rightWindowRow[yj] === 1;
        if (leftWindow && xi <= sideGutter + 4) {
            const gutterMass =
                this.sampleGridMass(0, yj) +
                this.sampleGridMass(1, yj) +
                this.sampleGridMass(sideGutter, yj);
            const playMass =
                this.sampleGridMass(sideGutter + 3, yj) +
                this.sampleGridMass(sideGutter + 4, yj) +
                this.sampleGridMass(sideGutter + 5, yj);
            if (gutterMass > playMass + 0.4) {
                if (vx < 7) vx = 7;
                if (vy < -3) vy = -3;
            }
        }
        if (rightWindow && xi >= n - 5 - sideGutter) {
            const gutterMass =
                this.sampleGridMass(n, yj) +
                this.sampleGridMass(n - 1, yj) +
                this.sampleGridMass(n - sideGutter, yj);
            const playMass =
                this.sampleGridMass(n - 3 - sideGutter, yj) +
                this.sampleGridMass(n - 4 - sideGutter, yj) +
                this.sampleGridMass(n - 5 - sideGutter, yj);
            if (gutterMass > playMass + 0.4) {
                if (vx > -7) vx = -7;
                if (vy < -3) vy = -3;
            }
        }
        return { vx, vy };
    }

    private crawlspaceAt(x: number, y: number, n: number): boolean {
        const i = Math.min(n - 1, Math.max(0, Math.floor(x * n)));
        const j = Math.min(n - 1, Math.max(0, Math.floor(y * n)));
        return this.isCrawlspace(i, j);
    }

    /**
     * Painted floors must not leak through the gutter into the crawlspace
     * underneath; that path drains bowls into the holes so they never fill.
     */
    private resolveCrawlspace(
        p: number,
        nx: number,
        ny: number,
        px: number,
        py: number,
        n: number,
        sideGutter: number,
        inLeftGutter: boolean,
        inRightGutter: boolean
    ): { nx: number; ny: number } {
        const ni = Math.min(n - 1, Math.max(0, Math.floor(nx * n)));
        const nj = Math.min(n - 1, Math.max(0, Math.floor(ny * n)));
        if (!this.isCrawlspace(ni, nj)) return { nx, ny };

        const oi = Math.min(n - 1, Math.max(0, Math.floor(px * n)));
        const alreadyUnder = this.isCrawlspace(oi, Math.min(n - 1, Math.max(0, Math.floor(py * n))));
        if (inLeftGutter || (alreadyUnder && ni < n / 2)) {
            nx = Math.min(nx, (sideGutter - 0.55) / n);
            this.velX[p] = Math.min(this.velX[p]!, 0);
            return { nx, ny };
        }
        if (inRightGutter || (alreadyUnder && ni >= n / 2)) {
            nx = Math.max(nx, 1 - (sideGutter - 0.55) / n);
            this.velX[p] = Math.max(this.velX[p]!, 0);
            return { nx, ny };
        }
        nx = px;
        ny = py;
        this.velX[p] = 0;
        return { nx, ny };
    }

    /** Hole in a wall that opens left to the gutter (not an open basin). */
    private gapOpensLeftToGutter(xi: number, yj: number): boolean {
        if (!this.rowClearToLeftGutter(xi, yj)) return false;
        const side = this.params.gutterCells;
        const n = this.params.n;
        for (let i = xi - 1; i >= side; i--) {
            if (yj > 0 && this.isOccupied(i, yj - 1)) return true;
            if (yj < n - 1 && this.isOccupied(i, yj + 1)) return true;
            if (yj > 1 && this.isOccupied(i, yj - 2)) return true;
            if (yj < n - 2 && this.isOccupied(i, yj + 2)) return true;
        }
        return false;
    }

    private gapOpensRightToGutter(xi: number, yj: number): boolean {
        if (!this.rowClearToRightGutter(xi, yj)) return false;
        const n = this.params.n;
        const side = this.params.gutterCells;
        for (let i = xi + 1; i <= n - 1 - side; i++) {
            if (yj > 0 && this.isOccupied(i, yj - 1)) return true;
            if (yj < n - 1 && this.isOccupied(i, yj + 1)) return true;
            if (yj > 1 && this.isOccupied(i, yj - 2)) return true;
            if (yj < n - 2 && this.isOccupied(i, yj + 2)) return true;
        }
        return false;
    }

    /**
     * Advance one game tick of `tickSeconds` wall time with a fixed number of MPM substeps.
     * Returns drain events this tick.
     */
    stepTick(tickSeconds: number): DrainEvent[] {
        this.lastDrains = [];
        const sub = this.params.fixedSubsteps;
        const subDt = this.params.dt;
        const slice = tickSeconds / sub;
        for (let s = 0; s < sub; s++) {
            this.advanceSubstep(subDt, true, slice);
        }
        this.tick++;
        return this.lastDrains;
    }

    private advanceSubstep(dt: number, emitAndDrain: boolean, emitSliceSec: number): void {
        this.resetGrid();
        this.particlesToGrid(dt);
        this.updateGridVelocities(dt);
        this.refreshWindowRows();
        this.gridToParticles(dt);
        this.applyParticleContacts();
        if (emitAndDrain) {
            this.emitFromSpigots(emitSliceSec);
            this.drainHoles(emitSliceSec);
            this.enforceParticleCap();
        }
    }

    private resetGrid(): void {
        this.gridVx.fill(0);
        this.gridVy.fill(0);
        this.gridMass.fill(0);
    }

    private gridIndex(i: number, j: number): number {
        const n = this.params.n;
        return i + (n + 1) * j;
    }

    private particlesToGrid(dt: number): void {
        const { n, particleMass: mass, vol, invDx, dx, bulkModulus, gamma, minJ, maxJ } = this.material();
        const invDx2 = invDx * invDx;
        const k1 = -4 * invDx2 * dt * vol;
        const maxP = this.params.maxPressure;

        for (let p = 0; p < this.count; p++) {
            let px = this.posX[p]!;
            let py = this.posY[p]!;
            if (!Number.isFinite(px) || !Number.isFinite(py)) {
                this.resetParticleKinematics(p);
                px = this.posX[p]!;
                py = this.posY[p]!;
            }

            const invx = px * invDx;
            const invy = py * invDx;
            const bx = Math.floor(invx - 0.5);
            const by = Math.floor(invy - 0.5);
            const fx = invx - bx;
            const fy = invy - by;
            const w = kernelWeights(fx, fy);

            let Jp = this.Jp[p]!;
            if (!Number.isFinite(Jp) || Jp <= 0) Jp = 1;
            const J = clampJ(Jp, minJ, maxJ);
            this.Jp[p] = J;
            const syrup = this.syrupAmount();
            // Soft EOS at low/mid visc so the jet compresses/splashes instead of buckling as a rope.
            const bulk = bulkModulus * (0.22 + 0.78 * syrup);
            let pressure = taitPressure(J, bulk, gamma);
            if (!Number.isFinite(pressure)) pressure = 0;
            // Fluids do not pull: tension re-collapses contact-separated piles.
            pressure = Math.max(0, Math.min(maxP, pressure));

            let c0 = this.C00[p]!;
            let c1 = this.C01[p]!;
            let c2 = this.C10[p]!;
            let c3 = this.C11[p]!;
            if (!Number.isFinite(c0)) c0 = 0;
            if (!Number.isFinite(c1)) c1 = 0;
            if (!Number.isFinite(c2)) c2 = 0;
            if (!Number.isFinite(c3)) c3 = 0;

            // Tiny Cauchy visc keeps the soup a fluid; the slider damps it toward syrup
            // (explicit μ·C at 0.35+ bounced off occupancy like grit).
            // Low slider: keep the original Cauchy fluid so soup still flows.
            // High slider: drop Cauchy (it bounced off occupancy) and rely on PIC + stick.
            const muNum = 0.45 * (1 - syrup) * (1 - syrup);
            let s0 = -pressure;
            let s1 = 0;
            let s2 = 0;
            let s3 = -pressure;
            if (muNum > 1e-6) {
                s0 += muNum * (c0 + c0);
                s1 += muNum * (c1 + c2);
                s2 += muNum * (c2 + c1);
                s3 += muNum * (c3 + c3);
            }
            const a0 = s0 * k1 + c0 * mass;
            const a1 = s1 * k1 + c1 * mass;
            const a2 = s2 * k1 + c2 * mass;
            const a3 = s3 * k1 + c3 * mass;
            let vx = this.velX[p]!;
            let vy = this.velY[p]!;
            if (!Number.isFinite(vx)) vx = 0;
            if (!Number.isFinite(vy)) vy = 0;
            const mvx = vx * mass;
            const mvy = vy * mass;

            for (let i = 0; i < 3; i++) {
                for (let j = 0; j < 3; j++) {
                    const gi = bx + i;
                    const gj = by + j;
                    if (gi < 0 || gj < 0 || gi > n || gj > n) continue;
                    const idx = this.gridIndex(gi, gj);
                    const weight = w[i]![0]! * w[j]![1]!;
                    const dposx = (i - fx) * dx;
                    const dposy = (j - fy) * dx;
                    this.gridVx[idx]! += weight * (mvx + a0 * dposx + a1 * dposy);
                    this.gridVy[idx]! += weight * (mvy + a2 * dposx + a3 * dposy);
                    this.gridMass[idx]! += weight * mass;
                }
            }
        }
    }

    private resetParticleKinematics(p: number): void {
        const { n, topGutterCells, spawnSpeed } = this.params;
        const c = this.color[p] ?? 0;
        const cx = this.holeCenters[c] ?? n / 2;
        this.posX[p] = (cx + 0.5) / n;
        this.posY[p] = 1 - (topGutterCells * 0.5) / n;
        this.velX[p] = 0;
        this.velY[p] = -spawnSpeed;
        this.Jp[p] = 1;
        this.C00[p] = 0;
        this.C01[p] = 0;
        this.C10[p] = 0;
        this.C11[p] = 0;
    }

    private material() {
        const p = this.params;
        return {
            n: p.n,
            particleMass: p.particleMass,
            vol: p.vol,
            dx: 1 / p.n,
            invDx: p.n,
            bulkModulus: p.bulkModulus,
            gamma: p.gamma,
            minJ: p.minJ,
            maxJ: p.maxJ,
            gravity: p.gravity,
            boundary: p.boundary,
            cfl: p.cfl
        };
    }

    /** 0 = water, 1 = thick syrup. Matches CONFIG.VISCOSITY.max of 0.8. */
    private viscosityAmount(): number {
        return Math.max(0, Math.min(1, this.params.dynamicViscosity / 0.8));
    }

    /**
     * Dissipation amount. Cubed so 0–mid stays watery;
     * linear stick every substep froze ramps even at 0.35.
     */
    private syrupAmount(): number {
        const t = this.viscosityAmount();
        return t * t * t;
    }

    /** Keep factor for tangent speed on occupancy (each MPM substep). */
    private wallFrictionKeep(): number {
        const extra = Math.max(0, this.syrupAmount() - 0.18);
        return 1 - 0.01 * extra;
    }

    private updateGridVelocities(dt: number): void {
        const { n, gravity, boundary } = this.material();
        for (let i = 0; i <= n; i++) {
            for (let j = 0; j <= n; j++) {
                const idx = this.gridIndex(i, j);
                const mass = this.gridMass[idx]!;
                if (mass <= 0) continue;
                let vx = this.gridVx[idx]! / mass;
                let vy = this.gridVy[idx]! / mass + gravity * dt;

                const x = i / n;
                const y = j / n;
                // Slip outer box (separate)
                if (x < boundary) vx = Math.max(0, vx);
                if (x > 1 - boundary) vx = Math.min(0, vx);
                if (y < boundary) vy = Math.max(0, vy);
                if (y > 1 - boundary) vy = Math.min(0, vy);

                const ci = Math.min(n - 1, Math.max(0, i));
                const cj = Math.min(n - 1, Math.max(0, j));
                const gutter = this.params.gutterCells;
                const inOverflowChannel = j >= n - this.params.topGutterCells || i <= gutter || i >= n - gutter;
                // Gutters are free overflow pipes: adjacent occupancy must not zero their flow.
                if (!inOverflowChannel) {
                    // High viscosity → no-slip (syrup sticks); low/mid → slip (water slides).
                    const keep = this.wallFrictionKeep();
                    if (this.isOccupied(ci, cj)) {
                        const emptyLeft = ci <= 0 || !this.isOccupied(ci - 1, cj);
                        const emptyRight = ci >= n - 1 || !this.isOccupied(ci + 1, cj);
                        const emptyDown = cj <= 0 || !this.isOccupied(ci, cj - 1);
                        const emptyUp = cj >= n - 1 || !this.isOccupied(ci, cj + 1);
                        if (emptyUp !== emptyDown) {
                            vy = 0;
                            vx *= keep;
                        } else if (emptyLeft !== emptyRight) {
                            vx = 0;
                            vy *= keep;
                        } else {
                            vx = 0;
                            vy = 0;
                        }
                    } else {
                        const slide = 4.5 * (1 - this.syrupAmount());
                        if (ci > 0 && this.isOccupied(ci - 1, cj)) vx = Math.max(0, vx) * keep;
                        if (ci < n - 1 && this.isOccupied(ci + 1, cj)) vx = Math.min(0, vx) * keep;
                        if (cj > 0 && this.isOccupied(ci, cj - 1)) {
                            vy = Math.max(0, vy) * keep;
                            // Hop off stair treads so mid-slider water is not wet snow.
                            if (slide > 0.5) {
                                const stepR =
                                    ci < n - 1 && !this.isOccupied(ci + 1, cj) && !this.isOccupied(ci + 1, cj - 1);
                                const stepL =
                                    ci > 0 && !this.isOccupied(ci - 1, cj) && !this.isOccupied(ci - 1, cj - 1);
                                if (stepR) {
                                    vx = Math.max(vx, slide);
                                    vy = Math.min(vy, -slide * 0.4);
                                }
                                if (stepL) {
                                    vx = Math.min(vx, -slide);
                                    vy = Math.min(vy, -slide * 0.4);
                                }
                            }
                        }
                        if (cj < n - 1 && this.isOccupied(ci, cj + 1)) vy = Math.min(0, vy) * keep;
                    }
                }

                this.gridVx[idx] = vx;
                this.gridVy[idx] = vy;
                this.gridMass[idx] = 1;
            }
        }
    }

    private gridToParticles(dt: number): void {
        const { n, invDx, dx, cfl, minJ, maxJ } = this.material();
        const scale = 4 * invDx;
        const maxSpeed = (cfl * dx) / Math.max(dt, 1e-12);
        const maxC = 50;

        for (let p = 0; p < this.count; p++) {
            const px = this.posX[p]!;
            const py = this.posY[p]!;
            const invx = px * invDx;
            const invy = py * invDx;
            const bx = Math.floor(invx - 0.5);
            const by = Math.floor(invy - 0.5);
            const fx = invx - bx;
            const fy = invy - by;
            const w = kernelWeights(fx, fy);

            let vx = 0;
            let vy = 0;
            let c00 = 0;
            let c01 = 0;
            let c10 = 0;
            let c11 = 0;

            for (let i = 0; i < 3; i++) {
                for (let j = 0; j < 3; j++) {
                    const gi = bx + i;
                    const gj = by + j;
                    if (gi < 0 || gj < 0 || gi > n || gj > n) continue;
                    const idx = this.gridIndex(gi, gj);
                    const weight = w[i]![0]! * w[j]![1]!;
                    const gvx = this.gridVx[idx]! * weight;
                    const gvy = this.gridVy[idx]! * weight;
                    vx += gvx;
                    vy += gvy;
                    const dposx = i - fx;
                    const dposy = j - fy;
                    c00 += gvx * dposx * scale;
                    c01 += gvx * dposy * scale;
                    c10 += gvy * dposx * scale;
                    c11 += gvy * dposy * scale;
                }
            }

            const topGutter = this.params.topGutterCells;
            const sideGutter = this.params.gutterCells;
            const inTopGutter = py >= (n - topGutter) / n;
            const inLeftGutter = px < sideGutter / n;
            const inRightGutter = px > 1 - sideGutter / n;
            const xi = Math.min(n - 1, Math.max(0, Math.floor(px * n)));
            const yj = Math.min(n - 1, Math.max(0, Math.floor(py * n)));
            // Pooled soup in the overflow channel sheds toward the nearer rim of the local basin.
            if (inTopGutter && Math.abs(vy) < 3) {
                const dir = this.overflowSpillDir(px);
                const spill = 8;
                if (dir !== 0 && vx * dir < spill) vx = dir * spill;
            }
            // Only accelerate down a true overflow pipe (solid on the play side).
            // An open basin next to the gutter must be allowed to fill and spill.
            if ((inLeftGutter || inRightGutter) && !inTopGutter) {
                const wallI = inLeftGutter ? sideGutter : n - 1 - sideGutter;
                const windowHere = this.leftWindowRow[yj] === 1 || this.rightWindowRow[yj] === 1;
                if (!windowHere) {
                    const above = yj < n - 1 && this.isOccupied(wallI, yj + 1);
                    const below = yj > 0 && this.isOccupied(wallI, yj - 1);
                    if (this.isOccupied(wallI, yj) && (above || below) && vy > -8) vy = -8;
                }
            }
            if (yj < n - topGutter) {
                ({ vx, vy } = this.windowDensityBoost(xi, yj, vx, vy, n, sideGutter));
                if (
                    xi >= sideGutter + 1 &&
                    xi <= sideGutter + 3 &&
                    yj > 10 &&
                    this.gapOpensLeftToGutter(xi, yj) &&
                    vx <= 0.5 &&
                    vx > -5
                ) {
                    vx = -5;
                }
                if (
                    xi <= n - 2 - sideGutter &&
                    xi >= n - sideGutter - 4 &&
                    yj > 10 &&
                    this.gapOpensRightToGutter(xi, yj) &&
                    vx >= -0.5 &&
                    vx < 5
                ) {
                    vx = 5;
                }
                if (
                    xi <= sideGutter + 5 &&
                    this.isOccupied(sideGutter, yj) &&
                    !this.isOccupied(sideGutter + 1, yj) &&
                    vx <= 0.5 &&
                    vx > -8
                ) {
                    vx = -8;
                }
                if (
                    xi >= n - sideGutter - 6 &&
                    this.isOccupied(n - 1 - sideGutter, yj) &&
                    !this.isOccupied(n - 2 - sideGutter, yj) &&
                    vx >= -0.5 &&
                    vx < 8
                ) {
                    vx = 8;
                }
            }

            const speed = Math.hypot(vx, vy);
            if (speed > maxSpeed) {
                const s = maxSpeed / speed;
                vx *= s;
                vy *= s;
            }

            c00 = clampMag(c00, maxC);
            c01 = clampMag(c01, maxC);
            c10 = clampMag(c10, maxC);
            c11 = clampMag(c11, maxC);

            // PIC blend: mild per substep so mid-slider ramps still flow.
            const extraSyrup = Math.max(0, this.syrupAmount() - 0.18);
            const keepC = 1 - 0.08 * extraSyrup;
            c00 *= keepC;
            c01 *= keepC;
            c10 *= keepC;
            c11 *= keepC;

            this.velX[p] = vx;
            this.velY[p] = vy;
            this.C00[p] = c00;
            this.C01[p] = c01;
            this.C10[p] = c10;
            this.C11[p] = c11;

            let nx = px + vx * dt;
            let ny = py + vy * dt;
            const edge = 0.4 / n;
            nx = Math.max(edge, Math.min(1 - edge, nx));
            ny = Math.max(edge, Math.min(1 - edge, ny));

            const ci = Math.min(n - 1, Math.max(0, Math.floor(nx * n)));
            const cj = Math.min(n - 1, Math.max(0, Math.floor(ny * n)));
            const gutterBottomY = (n - topGutter) / n;
            const inSideGutter = px < sideGutter / n || px > 1 - sideGutter / n;
            if (this.isOccupied(ci, cj)) {
                if (ci <= sideGutter && cj < n - topGutter) {
                    nx = Math.max(edge, (sideGutter - 0.55) / n);
                } else if (ci >= n - 1 - sideGutter && cj < n - topGutter) {
                    nx = Math.min(1 - edge, 1 - (sideGutter - 0.55) / n);
                } else if (inSideGutter) {
                    nx = px;
                } else if (!this.isOccupied(Math.floor(px * n), cj)) {
                    nx = px;
                    const syrup = this.syrupAmount();
                    if (syrup > 0.4) this.velX[p]! *= 1 - 0.45 * syrup;
                    else this.velX[p] = 0;
                } else if (!this.isOccupied(ci, Math.floor(py * n))) {
                    ny = py;
                    const syrup = this.syrupAmount();
                    const impact = Math.abs(this.velY[p]!);
                    if (this.velY[p]! < 0) this.velY[p] = 0;
                    // Only true water splashes; mid-slider must keep sliding down ramps.
                    if (syrup < 0.08) {
                        this.velX[p]! += (this.nextRandom() * 2 - 1) * impact * 0.8;
                    } else if (syrup > 0.4) {
                        this.velX[p]! *= 1 - 0.45 * syrup;
                    }
                } else {
                    nx = px;
                    ny = py;
                    this.velX[p] = 0;
                    this.velY[p] = 0;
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
                if (brimJ >= 0 && this.isOccupied(ci, brimJ)) {
                    ny = gutterBottomY + 0.2 / n;
                    this.velY[p] = Math.max(this.velY[p]!, 0);
                }
            }
            ({ nx, ny } = this.resolveCrawlspace(
                p,
                nx,
                ny,
                px,
                py,
                n,
                sideGutter,
                inLeftGutter,
                inRightGutter
            ));
            this.posX[p] = nx;
            this.posY[p] = ny;
            const fi = Math.min(n - 1, Math.max(0, Math.floor(this.posX[p]! * n)));
            const fj = Math.min(n - 1, Math.max(0, Math.floor(this.posY[p]! * n)));
            if (this.isOccupied(fi, fj)) {
                this.posX[p] = px;
                this.posY[p] =
                    inTopGutter && !inLeftGutter && !inRightGutter ? Math.max(py, gutterBottomY + 0.25 / n) : py;
                const ei = Math.min(n - 1, Math.max(0, Math.floor(this.posX[p]! * n)));
                const ej = Math.min(n - 1, Math.max(0, Math.floor(this.posY[p]! * n)));
                if (this.isOccupied(ei, ej)) {
                    this.posX[p] = px;
                    this.posY[p] = py;
                }
            }

            // Fluids only track volume; discard shear so F does not accumulate elastic memory.
            const divV = c00 + c11;
            let J = this.Jp[p]! * (1 + divV * dt);
            if (!Number.isFinite(J) || J <= 0) {
                this.Jp[p] = 1;
                this.C00[p] = 0;
                this.C01[p] = 0;
                this.C10[p] = 0;
                this.C11[p] = 0;
            } else {
                this.Jp[p] = clampJ(J, minJ, maxJ);
            }
            this.age[p]!++;
        }
    }

    /**
     * Push overlapping particles apart. MLS-MPM Tait pressure uses Jp (divergence
     * history), so particles that settle into the same point keep J≈1 and never
     * unclump. Contact uses current positions.
     */
    private applyParticleContacts(): void {
        const restCells = this.params.contactRestCells;
        const stiffness = this.params.contactStiffness;
        if (restCells <= 0 || stiffness <= 0 || this.count < 2) return;

        const n = this.params.n;
        const rest = restCells / n;
        const rest2 = rest * rest;
        const maxPush = rest;
        const edge = 0.4 / n;
        const gutterX = this.params.gutterCells / n;
        const topY = (n - this.params.topGutterCells) / n;
        const head = this.contactHead;
        const next = this.contactNext;
        const dPx = this.contactDx;
        const dPy = this.contactDy;

        head.fill(-1);
        dPx.fill(0, 0, this.count);
        dPy.fill(0, 0, this.count);

        for (let p = 0; p < this.count; p++) {
            const ix = Math.min(n - 1, Math.max(0, Math.floor(this.posX[p]! * n)));
            const iy = Math.min(n - 1, Math.max(0, Math.floor(this.posY[p]! * n)));
            const bin = ix + n * iy;
            next[p] = head[bin]!;
            head[bin] = p;
        }

        for (let p = 0; p < this.count; p++) {
            const px = this.posX[p]!;
            const py = this.posY[p]!;
            const pTop = py >= topY;
            const pSide = (px < gutterX || px > 1 - gutterX) && !pTop;
            const ix = Math.min(n - 1, Math.max(0, Math.floor(px * n)));
            const iy = Math.min(n - 1, Math.max(0, Math.floor(py * n)));
            const nb = 2;
            for (let jy = iy - nb; jy <= iy + nb; jy++) {
                if (jy < 0 || jy >= n) continue;
                for (let jx = ix - nb; jx <= ix + nb; jx++) {
                    if (jx < 0 || jx >= n) continue;
                    const bin = jx + n * jy;
                    for (let q = head[bin]!; q >= 0; q = next[q]!) {
                        if (q <= p) continue;
                        const qx = this.posX[q]!;
                        const qy = this.posY[q]!;
                        const qTop = qy >= topY;
                        const qSide = (qx < gutterX || qx > 1 - gutterX) && !qTop;
                        const dx = px - qx;
                        const dy = py - qy;
                        const d2 = dx * dx + dy * dy;
                        if (d2 >= rest2) continue;
                        // Top overflow stays loose so the brim does not seal.
                        // Side gutters keep full rest spacing so a 2-cell pipe
                        // cannot collapse into a dense corner clump.
                        let target = rest;
                        if (pTop || qTop) {
                            if (d2 > rest2 * 0.04) continue;
                            target = rest * 0.2;
                        } else if (pSide && qSide) {
                            target = rest;
                            if (d2 >= target * target) continue;
                        }

                        let nx: number;
                        let ny: number;
                        let dist: number;
                        if (d2 <= 1e-16) {
                            const u = (Math.imul(p + 3, 1597334677) ^ Math.imul(q + 7, 3812015801)) >>> 0;
                            const ang = u * 1.4629180792671596e-9;
                            nx = Math.cos(ang);
                            ny = Math.sin(ang);
                            dist = 0;
                        } else {
                            dist = Math.sqrt(d2);
                            nx = dx / dist;
                            ny = dy / dist;
                        }
                        const push = 0.5 * stiffness * (target - dist);
                        dPx[p]! += nx * push;
                        dPy[p]! += ny * push;
                        dPx[q]! -= nx * push;
                        dPy[q]! -= ny * push;

                        const rvx = this.velX[p]! - this.velX[q]!;
                        const rvy = this.velY[p]! - this.velY[q]!;
                        const vn = rvx * nx + rvy * ny;
                        if (vn < 0) {
                            const impulse = 0.5 * vn;
                            this.velX[p]! -= impulse * nx;
                            this.velY[p]! -= impulse * ny;
                            this.velX[q]! += impulse * nx;
                            this.velY[q]! += impulse * ny;
                        }
                    }
                }
            }
        }

        for (let p = 0; p < this.count; p++) {
            let dx = dPx[p]!;
            let dy = dPy[p]!;
            if (dx === 0 && dy === 0) continue;
            const mag = Math.hypot(dx, dy);
            if (mag > maxPush) {
                const s = maxPush / mag;
                dx *= s;
                dy *= s;
            }
            const ox = this.posX[p]!;
            const oy = this.posY[p]!;
            this.commitContactPos(p, ox + dx, oy + dy, ox, oy, n, edge);
        }
    }

    private commitContactPos(p: number, nx: number, ny: number, ox: number, oy: number, n: number, edge: number): void {
        nx = Math.max(edge, Math.min(1 - edge, nx));
        ny = Math.max(edge, Math.min(1 - edge, ny));
        if (this.freeAt(nx, ny, n)) {
            this.posX[p] = nx;
            this.posY[p] = ny;
            return;
        }
        for (let s = 0.75; s >= 0.15; s -= 0.2) {
            const tx = ox + (nx - ox) * s;
            const ty = oy + (ny - oy) * s;
            if (this.freeAt(tx, ty, n)) {
                this.posX[p] = Math.max(edge, Math.min(1 - edge, tx));
                this.posY[p] = Math.max(edge, Math.min(1 - edge, ty));
                return;
            }
        }
        if (this.freeAt(nx, oy, n)) {
            this.posX[p] = nx;
            this.posY[p] = oy;
            return;
        }
        if (this.freeAt(ox, ny, n)) {
            this.posX[p] = ox;
            this.posY[p] = ny;
            return;
        }
        this.posX[p] = ox;
        this.posY[p] = oy;
    }

    private occupiedAt(x: number, y: number, n: number): boolean {
        const i = Math.min(n - 1, Math.max(0, Math.floor(x * n)));
        const j = Math.min(n - 1, Math.max(0, Math.floor(y * n)));
        return this.isOccupied(i, j);
    }

    private freeAt(x: number, y: number, n: number): boolean {
        return !this.occupiedAt(x, y, n) && !this.crawlspaceAt(x, y, n);
    }

    private emitFromSpigots(sliceSec: number): void {
        const { emitPerColorPerSec, maxParticles } = this.params;
        const share = Math.floor(maxParticles / Math.max(1, this.colorCount));
        const counts = this.countByColor();

        for (let c = 0; c < this.colorCount; c++) {
            const overShare = counts[c]! >= share;
            const nearCap = this.count >= maxParticles - this.colorCount;
            const rate = overShare || nearCap ? emitPerColorPerSec * 0.2 : emitPerColorPerSec;
            this.emitAcc[c]! += rate * sliceSec;
            while (this.emitAcc[c]! >= 1 && this.count < maxParticles) {
                this.emitAcc[c]! -= 1;
                if (overShare && counts[c]! >= share && this.nextRandom() > 0.25) continue;
                this.spawnParticle(c);
                counts[c]!++;
            }
        }
    }

    private spawnParticle(colorIdx: number): void {
        const { n, spawnSpeed } = this.params;
        const cx = this.holeCenters[colorIdx]!;
        const visc = this.viscosityAmount();
        const watery = (1 - visc) * (1 - visc);
        // Compact syrup jet; water sprays across more of the mouth so it cannot buckle as a rope.
        const spigotDepth = 2;
        const xHalf = 0.45 + 2.2 * watery;
        const xOffset = (this.nextRandom() * 2 - 1) * (xHalf / n);
        const x = (cx + 0.5) / n + xOffset;
        const exitY = 1 - (spigotDepth - 0.3) / n;
        const y = exitY - this.nextRandom() * (0.4 / n);
        const p = this.count++;
        this.posX[p] = Math.max(0.4 / n, Math.min(1 - 0.4 / n, x));
        this.posY[p] = Math.max(0.4 / n, Math.min(1 - 0.4 / n, y));
        this.velX[p] = (this.nextRandom() - 0.5) * (0.35 + 8 * watery);
        this.velY[p] = -spawnSpeed - this.nextRandom() * (0.15 * spawnSpeed);
        this.Jp[p] = 1;
        this.C00[p] = 0;
        this.C01[p] = 0;
        this.C10[p] = 0;
        this.C11[p] = 0;
        this.color[p] = colorIdx;
        this.age[p] = 0;
    }

    private drainHoles(sliceSec: number): void {
        const { n, holeRadiusCells, drainPerColorPerSec, boundary } = this.params;
        for (let c = 0; c < this.colorCount; c++) {
            this.drainAcc[c]! += drainPerColorPerSec * sliceSec;
        }

        const holeYMax = Math.max(boundary + 0.04, (holeRadiusCells + 1.5) / n);

        for (let p = this.count - 1; p >= 0; p--) {
            const px = this.posX[p]!;
            const py = this.posY[p]!;
            if (py > holeYMax) continue;

            const ci = Math.min(n - 1, Math.max(0, Math.floor(px * n)));
            let hole = -1;
            for (let h = 0; h < this.holeCenters.length; h++) {
                const di = ci - this.holeCenters[h]!;
                if (di * di <= holeRadiusCells * holeRadiusCells) {
                    hole = h;
                    break;
                }
            }
            if (hole < 0) continue;
            if (this.drainAcc[hole]! < 1) continue;
            this.drainAcc[hole]! -= 1;

            const pc = this.color[p]!;
            if (pc === hole) {
                this.ownDrainedByColor[hole]!++;
            } else {
                this.stealByColor[hole]!++;
            }
            this.lastDrains.push({ holeColor: hole, particleColor: pc });
            this.swapRemove(p);
        }
    }

    private enforceParticleCap(): void {
        const { maxParticles } = this.params;
        if (this.count <= maxParticles) return;
        const share = Math.floor(maxParticles / Math.max(1, this.colorCount));
        const counts = this.countByColor();
        while (this.count > maxParticles) {
            let victimColor = 0;
            let maxOver = -1;
            for (let c = 0; c < this.colorCount; c++) {
                const over = counts[c]! - share;
                if (over > maxOver) {
                    maxOver = over;
                    victimColor = c;
                }
            }
            let oldest = -1;
            let oldestAge = -1;
            for (let p = 0; p < this.count; p++) {
                if (this.color[p] !== victimColor) continue;
                if (this.age[p]! > oldestAge) {
                    oldestAge = this.age[p]!;
                    oldest = p;
                }
            }
            if (oldest < 0) {
                this.swapRemove(this.count - 1);
            } else {
                this.swapRemove(oldest);
                counts[victimColor]!--;
            }
        }
    }

    private countByColor(): number[] {
        const counts = Array.from({ length: this.colorCount }, () => 0);
        for (let p = 0; p < this.count; p++) counts[this.color[p]!]!++;
        return counts;
    }

    private swapRemove(p: number): void {
        const last = this.count - 1;
        if (p !== last) {
            this.posX[p] = this.posX[last]!;
            this.posY[p] = this.posY[last]!;
            this.velX[p] = this.velX[last]!;
            this.velY[p] = this.velY[last]!;
            this.Jp[p] = this.Jp[last]!;
            this.C00[p] = this.C00[last]!;
            this.C01[p] = this.C01[last]!;
            this.C10[p] = this.C10[last]!;
            this.C11[p] = this.C11[last]!;
            this.color[p] = this.color[last]!;
            this.age[p] = this.age[last]!;
        }
        this.count = last;
    }

    packRenderSnapshot(): { soupB64: string; occupancyB64: string; particleCount: number } {
        return {
            soupB64: packSoupBase64(this.count, this.posX, this.posY, this.color),
            occupancyB64: packOccupancyBase64(this.occupancy),
            particleCount: this.count
        };
    }

    toPersistSnapshot(): SplashSimSnapshot {
        const packed = this.packRenderSnapshot();
        return {
            occupancyB64: packed.occupancyB64,
            soupB64: packed.soupB64,
            particleCount: this.count,
            stealByColor: [...this.stealByColor],
            ownDrainedByColor: [...this.ownDrainedByColor],
            emitAcc: [...this.emitAcc],
            drainAcc: [...this.drainAcc],
            rngState: this.rngState,
            tick: this.tick
        };
    }

    adoptRenderSnapshot(snap: {
        soupB64: string;
        occupancyB64: string;
        stealByColor?: number[];
        ownDrainedByColor?: number[];
    }): void {
        const occ = unpackOccupancyBase64(snap.occupancyB64, this.params.n);
        this.occupancy.set(occ);
        if (snap.stealByColor) {
            for (let i = 0; i < this.stealByColor.length; i++) {
                this.stealByColor[i] = snap.stealByColor[i] ?? 0;
            }
        }
        if (snap.ownDrainedByColor) {
            for (let i = 0; i < this.ownDrainedByColor.length; i++) {
                this.ownDrainedByColor[i] = snap.ownDrainedByColor[i] ?? 0;
            }
        }
        const soup = unpackSoupBase64(snap.soupB64);
        this.count = Math.min(soup.count, this.params.maxParticles);
        for (let i = 0; i < this.count; i++) {
            this.posX[i] = soup.x[i]!;
            this.posY[i] = soup.y[i]!;
            this.color[i] = soup.color[i]!;
            this.velX[i] = 0;
            this.velY[i] = 0;
            this.Jp[i] = 1;
        }
    }

    waveSpeed(): number {
        const density = this.params.particleMass / Math.max(this.params.vol, 1e-6);
        return taitWaveSpeed(this.params.bulkModulus, this.params.gamma, density);
    }
}

function clampMag(v: number, max: number): number {
    if (!Number.isFinite(v)) return 0;
    if (v > max) return max;
    if (v < -max) return -max;
    return v;
}

function kernelWeights(fx: number, fy: number): number[][] {
    const a0 = 1.5 - fx;
    const a1 = 1.5 - fy;
    const b0 = fx - 1.0;
    const b1 = fy - 1.0;
    const c0 = fx - 0.5;
    const c1 = fy - 0.5;
    return [
        [0.5 * a0 * a0, 0.5 * a1 * a1],
        [0.75 - b0 * b0, 0.75 - b1 * b1],
        [0.5 * c0 * c0, 0.5 * c1 * c1]
    ];
}
