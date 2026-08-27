/**
 * Typed-array MLS-MPM water sim for Splash.
 * Core loop ported from mls-mpm.js (MIT — see LICENSE.notice.ts).
 * Extensions: occupancy slip walls, multi-spigot emit, hole drains.
 *
 * Occupancy helpers live under `./occupancy/`; emit/drain in `./emitDrain`;
 * MLS P2G/G2P stay here.
 */

import { SPLASH_CONSTANTS } from '$lib/game/constants/gameConstants';
import { drainHoles, emitFromSpigots, type EmitDrainState } from './emitDrain';
import {
    applyHoleMouthFall,
    applyHoleMouthInflow,
    isOverHoleGap
} from './holeMouth';
import { clampJ, taitPressure } from './math';
import {
    cellIndex,
    collideParticleWithOccupancy,
    createEmptyOccupancy,
    holeCentersForColors,
    OccupancyFlow,
    packOccupancyBase64,
    applyOverflowAndSeepage
} from './occupancy';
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
    n: SPLASH_CONSTANTS.GRID_N,
    maxParticles: SPLASH_CONSTANTS.MAX_PARTICLES,
    particleMass: 1,
    vol: 1,
    gravity: SPLASH_CONSTANTS.GRAVITY,
    /** Small dt keeps MLS-MPM stable; substeps set wall-clock fall rate. */
    dt: 1.5e-4,
    fixedSubsteps: SPLASH_CONSTANTS.FIXED_SUBSTEPS,
    cfl: 0.35,
    /** Outer slip layer; keep thinner than side gutters so they stay usable. */
    boundary: 0.0125,
    density0: 1000,
    /** Soft EOS — high bulk modulus + floor compression was blowing particles apart. */
    bulkModulus: 80,
    /** 0 = watery splash; 0.8 = syrup/toothpaste (PIC + occupancy stick). */
    dynamicViscosity: SPLASH_CONSTANTS.CONFIG.VISCOSITY.default,
    gamma: 7,
    minJ: 0.7,
    maxJ: 1.3,
    gutterCells: SPLASH_CONSTANTS.GUTTER_CELLS,
    topGutterCells: SPLASH_CONSTANTS.TOP_GUTTER_CELLS,
    holeRadiusCells: SPLASH_CONSTANTS.HOLE_RADIUS_CELLS,
    spigotHalfWidthCells: SPLASH_CONSTANTS.SPIGOT_HALF_WIDTH_CELLS,
    spawnSpeed: SPLASH_CONSTANTS.CONFIG.SPAWN_SPEED.default,
    maxPressure: 400,
    /** ~1 cell so settled piles occupy volume and overflow instead of compacting. */
    contactRestCells: 1,
    contactStiffness: 0.55,
    emitPerColorPerSec: SPLASH_CONSTANTS.EMIT_PER_COLOR_PER_SEC,
    drainPerColorPerSec: SPLASH_CONSTANTS.DRAIN_PER_COLOR_PER_SEC
};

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

    private flow: OccupancyFlow;
    private contact: ParticleContact;
    /** Reused MLS quadratic kernel weights [i][0]=wx, [i][1]=wy. */
    private kernelW: number[][] = [
        [0, 0],
        [0, 0],
        [0, 0]
    ];

    /** Per-tick wall-hit accumulators for procedural SFX (reset in stepTick). */
    private audioImpactSum = 0;
    private audioImpactMax = 0;
    private audioHitCount = 0;
    private audioSpeedSum = 0;
    private audioSpeedSamples = 0;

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

    /** Stamp empty (0) or builder id (1-based compact player index). */
    stampCell(i: number, j: number, value: number): void {
        const { n } = this.params;
        if (i < 0 || j < 0 || i >= n || j >= n) return;
        this.occupancy[cellIndex(i, j, n)] = value & 0xf;
    }

    isOccupied(i: number, j: number): boolean {
        return this.flow.isOccupied(i, j);
    }

    /**
     * Advance one game tick of `tickSeconds` wall time with a fixed number of MPM substeps.
     * Host reads steal / own-drained accumulators after the tick.
     */
    stepTick(tickSeconds: number): void {
        this.audioImpactSum = 0;
        this.audioImpactMax = 0;
        this.audioHitCount = 0;
        this.audioSpeedSum = 0;
        this.audioSpeedSamples = 0;
        const sub = this.params.fixedSubsteps;
        const subDt = this.params.dt;
        const slice = tickSeconds / sub;
        for (let s = 0; s < sub; s++) {
            this.advanceSubstep(subDt, slice);
        }
        this.tick++;
    }

    /** Snapshot of wall-hit / flow metrics from the last `stepTick` (host SFX). */
    audioMetrics(): {
        impactSum: number;
        impactMax: number;
        hitCount: number;
        meanSpeed: number;
    } {
        return {
            impactSum: this.audioImpactSum,
            impactMax: this.audioImpactMax,
            hitCount: this.audioHitCount,
            meanSpeed:
                this.audioSpeedSamples > 0 ? this.audioSpeedSum / this.audioSpeedSamples : 0
        };
    }

    private recordWallImpact(impact: number): void {
        if (impact < SPLASH_CONSTANTS.SPLASH_SFX_MIN_IMPACT) return;
        this.audioImpactSum += impact;
        this.audioHitCount += 1;
        if (impact > this.audioImpactMax) this.audioImpactMax = impact;
    }

    private emitDrainState(): EmitDrainState {
        return {
            params: this.params,
            colorCount: this.colorCount,
            holeCenters: this.holeCenters,
            stealByColor: this.stealByColor,
            ownDrainedByColor: this.ownDrainedByColor,
            emitAcc: this.emitAcc,
            drainAcc: this.drainAcc,
            flow: this.flow,
            soa: this,
            nextRandom: () => this.nextRandom(),
            viscosityAmount: () => this.viscosityAmount()
        };
    }

    private advanceSubstep(dt: number, emitSliceSec: number): void {
        this.resetGrid();
        this.particlesToGrid(dt);
        this.updateGridVelocities(dt);
        this.flow.refreshWindowRows();
        this.gridToParticles(dt);
        this.contact.apply(
            this,
            (x, y) => this.flow.isBlocked(x, y),
            // Column packing starts a bit below mid-slider; watery stays splashy on ledges.
            Math.max(0, Math.min(1, (this.viscosityAmount() - 0.22) / 0.55))
        );
        const drainState = this.emitDrainState();
        emitFromSpigots(drainState, emitSliceSec);
        drainHoles(drainState, emitSliceSec);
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
                ({ vx, vy } = this.applyOuterSlip(vx, vy, x, y, boundary, i));

                const ci = Math.min(n - 1, Math.max(0, i));
                const cj = Math.min(n - 1, Math.max(0, j));
                const gutter = this.params.gutterCells;
                const inOverflowChannel =
                    j >= n - this.params.topGutterCells || i <= gutter || i >= n - gutter;
                // Only occupied nodes. Empty-neighbor clamps leaked through the
                // MLS kernel and blew streams that were not touching occupancy.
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
        boundary: number,
        gridI: number
    ): { vx: number; vy: number } {
        if (x < boundary) vx = Math.max(0, vx);
        if (x > 1 - boundary) vx = Math.min(0, vx);
        // Solid floor only outside hole mouths — otherwise soup rests on an invisible
        // lid across the gap and never enters the drain opening.
        const cellCx = x + 0.5 / this.params.n;
        if (
            y < boundary &&
            !isOverHoleGap(cellCx, this.params.n, this.holeCenters, this.params.holeRadiusCells)
        ) {
            vy = Math.max(0, vy);
        }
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
        if (!this.isOccupied(ci, cj)) return { vx, vy };
        const keep = this.wallFrictionKeep();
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

    private gridToParticles(dt: number): void {
        const { n, invDx, dx, cfl, minJ, maxJ } = this.material();
        const scale = 4 * invDx;
        const maxSpeed = (cfl * dx) / Math.max(dt, 1e-12);
        const maxC = 50;

        for (let p = 0; p < this.count; p++) {
            const px = this.posX[p]!;
            const py = this.posY[p]!;
            let { vx, vy, c00, c01, c10, c11 } = this.gatherFromGrid(px, py, invDx, n, scale);

            ({ vx, vy } = applyOverflowAndSeepage(
                this.flow,
                this.params,
                px,
                py,
                vx,
                vy,
                (i, j) => (this.sampleGridMass(i, j) > 0 ? 1 : 0)
            ));

            // Lip inflow: floor piles otherwise sit on both sides of the gap cliff.
            vx = applyHoleMouthInflow(
                px,
                py,
                vx,
                n,
                this.holeCenters,
                this.params.holeRadiusCells
            );

            ({ vx, vy } = applyHoleMouthFall(
                px,
                py,
                vx,
                vy,
                n,
                this.holeCenters,
                this.params.holeRadiusCells
            ));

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

            const impact = collideParticleWithOccupancy(
                this,
                p,
                this.flow,
                this.params,
                px,
                py,
                vx,
                vy,
                dt,
                this.syrupAmount(),
                () => this.nextRandom()
            );
            this.recordWallImpact(impact);
            this.audioSpeedSum += Math.hypot(this.velX[p]!, this.velY[p]!);
            this.audioSpeedSamples += 1;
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
        let wSum = 0;
        const pj = Math.min(n - 1, Math.max(0, Math.floor(py * n)));

        for (let i = 0; i < 3; i++) {
            for (let j = 0; j < 3; j++) {
                const gi = bx + i;
                const gj = by + j;
                if (gi < 0 || gj < 0 || gi > n || gj > n) continue;
                if (this.skipPlayAreaSolidNode(gi, gj, pj)) continue;
                const idx = this.gridIndex(gi, gj);
                const weight = w[i]![0]! * w[j]![1]!;
                wSum += weight;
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
        if (wSum > 1e-8 && Math.abs(wSum - 1) > 1e-6) {
            const inv = 1 / wSum;
            vx *= inv;
            vy *= inv;
            c00 *= inv;
            c01 *= inv;
            c10 *= inv;
            c11 *= inv;
        }
        return { vx, vy, c00, c01, c10, c11 };
    }

    /**
     * Occupied play-area nodes still sit in the 3×3 kernel. Skip them for
     * play-area particles so a gapped stream is not blown sideways. Top-gutter
     * particles keep coupling so a painted lid cannot swallow the nozzle.
     */
    private skipPlayAreaSolidNode(gi: number, gj: number, pj: number): boolean {
        const n = this.params.n;
        const gutter = this.params.gutterCells;
        const top = this.params.topGutterCells;
        if (pj >= n - top) return false;
        if (gj >= n - top || gi <= gutter || gi >= n - gutter) return false;
        const ci = Math.min(n - 1, Math.max(0, gi));
        const cj = Math.min(n - 1, Math.max(0, gj));
        return this.isOccupied(ci, cj);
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
