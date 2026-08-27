/**
 * Particle-particle contact: spatial hash + Jacobi push.
 * MLS-MPM Tait pressure uses Jp (divergence history), so particles that settle
 * into the same point keep J≈1 and never unclump. Contact uses current positions.
 */

export interface ParticleContactParams {
    n: number;
    maxParticles: number;
    contactRestCells: number;
    contactStiffness: number;
    topGutterCells: number;
}

export interface ParticleContactSoA {
    count: number;
    posX: Float32Array;
    posY: Float32Array;
    velX: Float32Array;
    velY: Float32Array;
}

export class ParticleContact {
    private head: Int32Array;
    private next: Int32Array;
    private dPx: Float32Array;
    private dPy: Float32Array;
    private params: ParticleContactParams;

    constructor(params: ParticleContactParams) {
        this.params = params;
        const { n, maxParticles } = params;
        this.head = new Int32Array(n * n);
        this.next = new Int32Array(maxParticles);
        this.dPx = new Float32Array(maxParticles);
        this.dPy = new Float32Array(maxParticles);
    }

    apply(
        soa: ParticleContactSoA,
        isBlocked: (x: number, y: number) => boolean,
        streamCohesion = 0
    ): void {
        const restCells = this.params.contactRestCells;
        const stiffness = this.params.contactStiffness;
        if (restCells <= 0 || stiffness <= 0 || soa.count < 2) return;

        const n = this.params.n;
        const rest = restCells / n;
        const rest2 = rest * rest;
        const maxPush = rest;
        const edge = 0.4 / n;
        const topY = (n - this.params.topGutterCells) / n;

        this.buildSpatialHash(soa, n);
        this.accumulatePushes(soa, n, rest, rest2, stiffness, topY, streamCohesion);
        this.commitPushes(soa, maxPush, edge, isBlocked);
    }

    private buildSpatialHash(soa: ParticleContactSoA, n: number): void {
        const head = this.head;
        const next = this.next;
        const dPx = this.dPx;
        const dPy = this.dPy;

        head.fill(-1);
        dPx.fill(0, 0, soa.count);
        dPy.fill(0, 0, soa.count);

        for (let p = 0; p < soa.count; p++) {
            const ix = Math.min(n - 1, Math.max(0, Math.floor(soa.posX[p]! * n)));
            const iy = Math.min(n - 1, Math.max(0, Math.floor(soa.posY[p]! * n)));
            const bin = ix + n * iy;
            next[p] = head[bin]!;
            head[bin] = p;
        }
    }

    private accumulatePushes(
        soa: ParticleContactSoA,
        n: number,
        rest: number,
        rest2: number,
        stiffness: number,
        topY: number,
        streamCohesion: number
    ): void {
        const head = this.head;
        const next = this.next;
        const dPx = this.dPx;
        const dPy = this.dPy;

        for (let p = 0; p < soa.count; p++) {
            const px = soa.posX[p]!;
            const py = soa.posY[p]!;
            const pTop = py >= topY;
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
                        const qx = soa.posX[q]!;
                        const qy = soa.posY[q]!;
                        const qTop = qy >= topY;
                        const dx = px - qx;
                        const dy = py - qy;
                        const d2 = dx * dx + dy * dy;
                        if (d2 >= rest2) continue;
                        // Top overflow stays loose so the brim does not seal.
                        // Side gutters keep full rest spacing (same rest2 gate above).
                        let target = rest;
                        const fallingColumn =
                            streamCohesion > 0 &&
                            !pTop &&
                            !qTop &&
                            soa.velY[p]! < -2 &&
                            soa.velY[q]! < -2 &&
                            Math.abs(dx) < rest * 0.55 &&
                            Math.abs(dy) > Math.abs(dx) * 0.5;
                        if (pTop || qTop) {
                            if (d2 > rest2 * 0.04) continue;
                            target = rest * 0.2;
                        } else if (fallingColumn) {
                            // Viscous falling column: closer vertical spacing (less bead breakup).
                            target = rest * (1 - 0.48 * streamCohesion);
                        }

                        let nx: number;
                        let ny: number;
                        let dist: number;
                        if (d2 <= 1e-16) {
                            const u =
                                (Math.imul(p + 3, 1597334677) ^ Math.imul(q + 7, 3812015801)) >>> 0;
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

                        const rvx = soa.velX[p]! - soa.velX[q]!;
                        const rvy = soa.velY[p]! - soa.velY[q]!;
                        const vn = rvx * nx + rvy * ny;
                        if (vn < 0) {
                            const impulse = 0.5 * vn;
                            soa.velX[p]! -= impulse * nx;
                            soa.velY[p]! -= impulse * ny;
                            soa.velX[q]! += impulse * nx;
                            soa.velY[q]! += impulse * ny;
                        }
                        // Keep a falling column from shearing sideways into beads.
                        if (fallingColumn) {
                            const mix = 0.18 * streamCohesion;
                            const mx = (soa.velX[p]! + soa.velX[q]!) * 0.5;
                            soa.velX[p]! += (mx - soa.velX[p]!) * mix;
                            soa.velX[q]! += (mx - soa.velX[q]!) * mix;
                        }
                    }
                }
            }
        }
    }

    private commitPushes(
        soa: ParticleContactSoA,
        maxPush: number,
        edge: number,
        isBlocked: (x: number, y: number) => boolean
    ): void {
        const dPx = this.dPx;
        const dPy = this.dPy;
        for (let p = 0; p < soa.count; p++) {
            let dx = dPx[p]!;
            let dy = dPy[p]!;
            if (dx === 0 && dy === 0) continue;
            const mag = Math.hypot(dx, dy);
            if (mag > maxPush) {
                const s = maxPush / mag;
                dx *= s;
                dy *= s;
            }
            const ox = soa.posX[p]!;
            const oy = soa.posY[p]!;
            this.commitContactPos(soa, p, ox + dx, oy + dy, ox, oy, edge, isBlocked);
        }
    }

    private commitContactPos(
        soa: ParticleContactSoA,
        p: number,
        nx: number,
        ny: number,
        ox: number,
        oy: number,
        edge: number,
        isBlocked: (x: number, y: number) => boolean
    ): void {
        nx = Math.max(edge, Math.min(1 - edge, nx));
        ny = Math.max(edge, Math.min(1 - edge, ny));
        if (!isBlocked(nx, ny)) {
            soa.posX[p] = nx;
            soa.posY[p] = ny;
            return;
        }
        for (let s = 0.75; s >= 0.15; s -= 0.2) {
            const tx = ox + (nx - ox) * s;
            const ty = oy + (ny - oy) * s;
            if (!isBlocked(tx, ty)) {
                soa.posX[p] = Math.max(edge, Math.min(1 - edge, tx));
                soa.posY[p] = Math.max(edge, Math.min(1 - edge, ty));
                return;
            }
        }
        if (!isBlocked(nx, oy)) {
            soa.posX[p] = nx;
            soa.posY[p] = oy;
            return;
        }
        if (!isBlocked(ox, ny)) {
            soa.posX[p] = ox;
            soa.posY[p] = ny;
            return;
        }
        soa.posX[p] = ox;
        soa.posY[p] = oy;
    }
}
