/**
 * Typed-array MLS-MPM water sim for Splash.
 * Core loop ported from mls-mpm.js (MIT — see LICENSE.notice.ts).
 * Extensions: occupancy slip walls, multi-spigot emit, hole drains.
 *
 * Occupancy-flow queries live in occupancyFlow.ts; particle contact in particleContact.ts.
 */

import { clampJ, taitPressure } from './math';
import { cellIndex, createEmptyOccupancy, holeCentersForColors, packOccupancyBase64 } from './occupancy';
import { OccupancyFlow, SEEPAGE_MIN_ROW } from './occupancyFlow';
import { ParticleContact } from './particleContact';
import { packSoupBase64 } from './pack';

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
    private flow: OccupancyFlow;
    private contact: ParticleContact;
    /** Reused MLS quadratic kernel weights [i][0]=wx, [i][1]=wy. */
    private kernelW: number[][] = [
        [0, 0],
        [0, 0],
        [0, 0]
    ];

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

        this.holeCenters = holeCentersForColors(opts.colorCount, n, this.params.gutterCells);
        this.flow = new OccupancyFlow(
            this.occupancy,
            {
                n,
                gutterCells: this.params.gutterCells,
                topGutterCells: this.params.topGutterCells,
                holeRadiusCells: this.params.holeRadiusCells
            },
            this.holeCenters
        );
        this.contact = new ParticleContact({
            n,
            maxParticles,
            contactRestCells: this.params.contactRestCells,
            contactStiffness: this.params.contactStiffness,
            topGutterCells: this.params.topGutterCells
        });

        this.stealByColor = Array.from({ length: opts.colorCount }, () => 0);
        this.ownDrainedByColor = Array.from({ length: opts.colorCount }, () => 0);
        this.emitAcc = Array.from({ length: opts.colorCount }, () => 0);
        this.drainAcc = Array.from({ length: opts.colorCount }, () => 0);
    }

    /** Mulberry32 */
    private nextRandom(): number {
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
        return this.flow.isOccupied(i, j);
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
            this.advanceSubstep(subDt, slice);
        }
        this.tick++;
        return this.lastDrains;
    }

    private advanceSubstep(dt: number, emitSliceSec: number): void {
        this.resetGrid();
        this.particlesToGrid(dt);
        this.updateGridVelocities(dt);
        this.flow.refreshWindowRows();
        this.gridToParticles(dt);
        this.contact.apply(this, (x, y) => this.flow.isBlocked(x, y));
        this.emitFromSpigots(emitSliceSec);
        this.drainHoles(emitSliceSec);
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

    private sampleGridMass(i: number, j: number): number {
        const n = this.params.n;
        const ii = Math.min(n, Math.max(0, i));
        const jj = Math.min(n, Math.max(0, j));
        return this.gridMass[this.gridIndex(ii, jj)] ?? 0;
    }

    private fillKernelWeights(fx: number, fy: number): number[][] {
        const w = this.kernelW;
        const a0 = 1.5 - fx;
        const a1 = 1.5 - fy;
        const b0 = fx - 1.0;
        const b1 = fy - 1.0;
        const c0 = fx - 0.5;
        const c1 = fy - 0.5;
        w[0]![0] = 0.5 * a0 * a0;
        w[0]![1] = 0.5 * a1 * a1;
        w[1]![0] = 0.75 - b0 * b0;
        w[1]![1] = 0.75 - b1 * b1;
        w[2]![0] = 0.5 * c0 * c0;
        w[2]![1] = 0.5 * c1 * c1;
        return w;
    }

    private particlesToGrid(dt: number): void {
        const { n, particleMass: mass, vol, invDx, dx, bulkModulus, gamma, minJ, maxJ } =
            this.material();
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
            const w = this.fillKernelWeights(fx, fy);

            const stress = this.particleCauchyStress(p, bulkModulus, gamma, minJ, maxJ, maxP);
            const a0 = stress.s0 * k1 + stress.c0 * mass;
            const a1 = stress.s1 * k1 + stress.c1 * mass;
            const a2 = stress.s2 * k1 + stress.c2 * mass;
            const a3 = stress.s3 * k1 + stress.c3 * mass;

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

    private particleCauchyStress(
        p: number,
        bulkModulus: number,
        gamma: number,
        minJ: number,
        maxJ: number,
        maxP: number
    ): { s0: number; s1: number; s2: number; s3: number; c0: number; c1: number; c2: number; c3: number } {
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

        // Low slider: keep Cauchy fluid. High slider: drop Cauchy (bounced off occupancy).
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
        return { s0, s1, s2, s3, c0, c1, c2, c3 };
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
                ({ vx, vy } = this.applyOuterSlip(vx, vy, x, y, boundary));

                const ci = Math.min(n - 1, Math.max(0, i));
                const cj = Math.min(n - 1, Math.max(0, j));
                const gutter = this.params.gutterCells;
                const inOverflowChannel =
                    j >= n - this.params.topGutterCells || i <= gutter || i >= n - gutter;
                // Gutters are free overflow pipes: adjacent occupancy must not zero their flow.
                if (!inOverflowChannel) {
                    ({ vx, vy } = this.applyOccupancyNodeVelocity(vx, vy, ci, cj, n));
                }

                this.gridVx[idx] = vx;
                this.gridVy[idx] = vy;
            }
        }
    }

    private applyOuterSlip(
        vx: number,
        vy: number,
        x: number,
        y: number,
        boundary: number
    ): { vx: number; vy: number } {
        if (x < boundary) vx = Math.max(0, vx);
        if (x > 1 - boundary) vx = Math.min(0, vx);
        if (y < boundary) vy = Math.max(0, vy);
        if (y > 1 - boundary) vy = Math.min(0, vy);
        return { vx, vy };
    }

    private applyOccupancyNodeVelocity(
        vx: number,
        vy: number,
        ci: number,
        cj: number,
        n: number
    ): { vx: number; vy: number } {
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
            return { vx, vy };
        }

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
        return { vx, vy };
    }

    private gridToParticles(dt: number): void {
        const { n, invDx, dx, cfl, minJ, maxJ } = this.material();
        const scale = 4 * invDx;
        const maxSpeed = (cfl * dx) / Math.max(dt, 1e-12);
        const maxC = 50;

        for (let p = 0; p < this.count; p++) {
            const px = this.posX[p]!;
            const py = this.posY[p]!;
            let { vx, vy, c00, c01, c10, c11 } = this.gatherFromGrid(px, py, invDx, n, scale);

            ({ vx, vy } = this.applyOverflowAndSeepage(px, py, vx, vy, n));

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

            this.collideParticleWithOccupancy(p, px, py, vx, vy, dt, n);
            this.advectJp(p, c00, c11, dt, minJ, maxJ);
            this.age[p]!++;
        }
    }

    private gatherFromGrid(
        px: number,
        py: number,
        invDx: number,
        n: number,
        scale: number
    ): { vx: number; vy: number; c00: number; c01: number; c10: number; c11: number } {
        const invx = px * invDx;
        const invy = py * invDx;
        const bx = Math.floor(invx - 0.5);
        const by = Math.floor(invy - 0.5);
        const fx = invx - bx;
        const fy = invy - by;
        const w = this.fillKernelWeights(fx, fy);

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
        return { vx, vy, c00, c01, c10, c11 };
    }

    private applyOverflowAndSeepage(
        px: number,
        py: number,
        vx: number,
        vy: number,
        n: number
    ): { vx: number; vy: number } {
        const topGutter = this.params.topGutterCells;
        const sideGutter = this.params.gutterCells;
        const inTopGutter = py >= (n - topGutter) / n;
        const inLeftGutter = px < sideGutter / n;
        const inRightGutter = px > 1 - sideGutter / n;
        const { i: xi, j: yj } = this.flow.cellAt(px, py);

        // Pooled soup in the overflow channel sheds toward the nearer rim of the local basin.
        if (inTopGutter && Math.abs(vy) < 3) {
            const dir = this.flow.overflowSpillDir(px);
            const spill = 8;
            if (dir !== 0 && vx * dir < spill) vx = dir * spill;
        }
        // Only accelerate down a true overflow pipe (solid on the play side).
        if ((inLeftGutter || inRightGutter) && !inTopGutter) {
            const wallI = inLeftGutter ? sideGutter : n - 1 - sideGutter;
            const windowHere = this.flow.leftWindowAt(yj) || this.flow.rightWindowAt(yj);
            if (!windowHere) {
                const above = yj < n - 1 && this.isOccupied(wallI, yj + 1);
                const below = yj > 0 && this.isOccupied(wallI, yj - 1);
                if (this.isOccupied(wallI, yj) && (above || below) && vy > -8) vy = -8;
            }
        }
        if (yj < n - topGutter) {
            const seepLeft =
                !inLeftGutter &&
                !inRightGutter &&
                xi >= sideGutter + 1 &&
                xi <= sideGutter + 3 &&
                yj >= SEEPAGE_MIN_ROW &&
                this.flow.gapOpensToGutter(-1, xi, yj);
            const seepRight =
                !inLeftGutter &&
                !inRightGutter &&
                xi <= n - 2 - sideGutter &&
                xi >= n - sideGutter - 4 &&
                yj >= SEEPAGE_MIN_ROW &&
                this.flow.gapOpensToGutter(1, xi, yj);
            // Seepage into an empty gutter beats window density (packed gutter → emptier room).
            // Particles already in a gutter must not be shoved back by window boost.
            if (seepLeft && vx > -5) {
                vx = -5;
            } else if (seepRight && vx < 5) {
                vx = 5;
            } else if (!inLeftGutter && !inRightGutter) {
                // Window boost compares occupied-node presence, not raw P2G mass
                // (a dense gutter would otherwise shove soup back out of seepage gaps).
                ({ vx, vy } = this.flow.windowDensityBoost(xi, yj, vx, vy, (i, j) =>
                    this.sampleGridMass(i, j) > 0 ? 1 : 0
                ));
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
        return { vx, vy };
    }

    private collideParticleWithOccupancy(
        p: number,
        px: number,
        py: number,
        vx: number,
        vy: number,
        dt: number,
        n: number
    ): void {
        const topGutter = this.params.topGutterCells;
        const sideGutter = this.params.gutterCells;
        const inTopGutter = py >= (n - topGutter) / n;
        const inLeftGutter = px < sideGutter / n;
        const inRightGutter = px > 1 - sideGutter / n;
        const edge = 0.4 / n;
        let nx = Math.max(edge, Math.min(1 - edge, px + vx * dt));
        let ny = Math.max(edge, Math.min(1 - edge, py + vy * dt));

        const { i: ci, j: cj } = this.flow.cellAt(nx, ny);
        const gutterBottomY = (n - topGutter) / n;
        const inSideGutter = inLeftGutter || inRightGutter;
        if (this.isOccupied(ci, cj)) {
            if (ci <= sideGutter && cj < n - topGutter) {
                nx = Math.max(edge, (sideGutter - 0.55) / n);
            } else if (ci >= n - 1 - sideGutter && cj < n - topGutter) {
                nx = Math.min(1 - edge, 1 - (sideGutter - 0.55) / n);
            } else if (inSideGutter) {
                nx = px;
            } else {
                const { i: pxI } = this.flow.cellAt(px, py);
                const { j: pyJ } = this.flow.cellAt(px, py);
                if (!this.isOccupied(pxI, cj)) {
                    nx = px;
                    const syrup = this.syrupAmount();
                    if (syrup > 0.4) this.velX[p]! *= 1 - 0.45 * syrup;
                    else this.velX[p] = 0;
                } else if (!this.isOccupied(ci, pyJ)) {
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

        const crawl = this.flow.resolveCrawlspaceMove(
            nx,
            ny,
            px,
            py,
            inLeftGutter,
            inRightGutter
        );
        nx = crawl.nx;
        ny = crawl.ny;
        if (crawl.vxMode === 'min0') this.velX[p] = Math.min(this.velX[p]!, 0);
        else if (crawl.vxMode === 'max0') this.velX[p] = Math.max(this.velX[p]!, 0);
        else if (crawl.vxMode === 'zero') this.velX[p] = 0;

        this.posX[p] = nx;
        this.posY[p] = ny;
        const { i: fi, j: fj } = this.flow.cellAt(this.posX[p]!, this.posY[p]!);
        if (this.isOccupied(fi, fj)) {
            this.posX[p] = px;
            this.posY[p] =
                inTopGutter && !inLeftGutter && !inRightGutter
                    ? Math.max(py, gutterBottomY + 0.25 / n)
                    : py;
            const { i: ei, j: ej } = this.flow.cellAt(this.posX[p]!, this.posY[p]!);
            if (this.isOccupied(ei, ej)) {
                this.posX[p] = px;
                this.posY[p] = py;
            }
        }
    }

    private advectJp(p: number, c00: number, c11: number, dt: number, minJ: number, maxJ: number): void {
        // Fluids only track volume; discard shear so F does not accumulate elastic memory.
        const divV = c00 + c11;
        const J = this.Jp[p]! * (1 + divV * dt);
        if (!Number.isFinite(J) || J <= 0) {
            this.Jp[p] = 1;
            this.C00[p] = 0;
            this.C01[p] = 0;
            this.C10[p] = 0;
            this.C11[p] = 0;
        } else {
            this.Jp[p] = clampJ(J, minJ, maxJ);
        }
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
        if (this.count >= this.params.maxParticles) return;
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

    private particleAtHole(p: number): number {
        const { n, holeRadiusCells, boundary } = this.params;
        const py = this.posY[p]!;
        const holeYMax = Math.max(boundary + 0.04, (holeRadiusCells + 1.5) / n);
        if (py > holeYMax) return -1;

        const { i: ci } = this.flow.cellAt(this.posX[p]!, py);
        for (let h = 0; h < this.holeCenters.length; h++) {
            const di = ci - this.holeCenters[h]!;
            if (di * di <= holeRadiusCells * holeRadiusCells) return h;
        }
        return -1;
    }

    private recordDrain(hole: number, particleColor: number): void {
        if (particleColor === hole) {
            this.ownDrainedByColor[hole]!++;
        } else {
            this.stealByColor[hole]!++;
        }
        this.lastDrains.push({ holeColor: hole, particleColor });
    }

    private drainHoles(sliceSec: number): void {
        const { drainPerColorPerSec } = this.params;
        for (let c = 0; c < this.colorCount; c++) {
            this.drainAcc[c]! += drainPerColorPerSec * sliceSec;
        }

        for (let p = this.count - 1; p >= 0; p--) {
            const hole = this.particleAtHole(p);
            if (hole < 0) continue;
            if (this.drainAcc[hole]! < 1) continue;
            this.drainAcc[hole]! -= 1;
            this.recordDrain(hole, this.color[p]!);
            this.swapRemove(p);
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
}

function clampMag(v: number, max: number): number {
    if (!Number.isFinite(v)) return 0;
    if (v > max) return max;
    if (v < -max) return -max;
    return v;
}
