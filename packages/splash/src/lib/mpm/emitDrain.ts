/**
 * Spigot emit and hole drain for Splash Soup.
 */

import { holeDrainYMax } from './holeMouth';
import type { OccupancyFlow } from './occupancy';

export interface EmitDrainParams {
    n: number;
    maxParticles: number;
    boundary: number;
    holeRadiusCells: number;
    spawnSpeed: number;
    emitPerColorPerSec: number;
    drainPerColorPerSec: number;
}

export interface EmitDrainSoA {
    count: number;
    posX: Float32Array;
    posY: Float32Array;
    velX: Float32Array;
    velY: Float32Array;
    Jp: Float32Array;
    C00: Float32Array;
    C01: Float32Array;
    C10: Float32Array;
    C11: Float32Array;
    color: Uint8Array;
    age: Uint32Array;
}

export interface EmitDrainState {
    params: EmitDrainParams;
    colorCount: number;
    holeCenters: number[];
    stealByColor: number[];
    ownDrainedByColor: number[];
    emitAcc: number[];
    drainAcc: number[];
    flow: OccupancyFlow;
    soa: EmitDrainSoA;
    nextRandom: () => number;
    viscosityAmount: () => number;
}

function requireHoleCenter(holeCenters: number[], colorIdx: number): number {
    const cx = holeCenters[colorIdx];
    if (cx === undefined) {
        throw new Error(`Missing hole center for color ${colorIdx}`);
    }
    return cx;
}

function requireColor(color: Uint8Array, p: number, colorCount: number): number {
    const c = color[p];
    if (c === undefined || c < 0 || c >= colorCount) {
        throw new Error(`Invalid particle color at ${p}: ${c}`);
    }
    return c;
}

function countByColor(soa: EmitDrainSoA, colorCount: number): number[] {
    const counts = Array.from({ length: colorCount }, () => 0);
    for (let p = 0; p < soa.count; p++) counts[soa.color[p]!]!++;
    return counts;
}

export function swapRemove(soa: EmitDrainSoA, p: number): void {
    const last = soa.count - 1;
    if (p !== last) {
        soa.posX[p] = soa.posX[last]!;
        soa.posY[p] = soa.posY[last]!;
        soa.velX[p] = soa.velX[last]!;
        soa.velY[p] = soa.velY[last]!;
        soa.Jp[p] = soa.Jp[last]!;
        soa.C00[p] = soa.C00[last]!;
        soa.C01[p] = soa.C01[last]!;
        soa.C10[p] = soa.C10[last]!;
        soa.C11[p] = soa.C11[last]!;
        soa.color[p] = soa.color[last]!;
        soa.age[p] = soa.age[last]!;
    }
    soa.count = last;
}

export function spawnParticle(state: EmitDrainState, colorIdx: number): void {
    const { params, holeCenters, soa, nextRandom, viscosityAmount } = state;
    if (soa.count >= params.maxParticles) return;
    if (colorIdx < 0 || colorIdx >= state.colorCount) {
        throw new Error(`spawnParticle color out of range: ${colorIdx}`);
    }
    const { n, spawnSpeed } = params;
    const cx = requireHoleCenter(holeCenters, colorIdx);
    const visc = viscosityAmount();
    const watery = (1 - visc) * (1 - visc);
    const spigotDepth = 2;
    // Mild watery spray — enough to splash on impact, not enough to bead the free stream.
    const xHalf = 0.35 + 0.9 * watery;
    const xOffset = (nextRandom() * 2 - 1) * (xHalf / n);
    const x = (cx + 0.5) / n + xOffset;
    const exitY = 1 - (spigotDepth - 0.3) / n;
    const yJitter = (0.3 - 0.18 * visc) / n;
    const y = exitY - nextRandom() * yJitter;
    const p = soa.count++;
    soa.posX[p] = Math.max(0.4 / n, Math.min(1 - 0.4 / n, x));
    soa.posY[p] = Math.max(0.4 / n, Math.min(1 - 0.4 / n, y));
    soa.velX[p] = (nextRandom() - 0.5) * (0.2 + 2.2 * watery);
    soa.velY[p] = -spawnSpeed - nextRandom() * (0.12 * spawnSpeed);
    soa.Jp[p] = 1;
    soa.C00[p] = 0;
    soa.C01[p] = 0;
    soa.C10[p] = 0;
    soa.C11[p] = 0;
    soa.color[p] = colorIdx;
    soa.age[p] = 0;
}

export function emitFromSpigots(state: EmitDrainState, sliceSec: number): void {
    const { params, colorCount, emitAcc, soa, nextRandom } = state;
    const { emitPerColorPerSec, maxParticles } = params;
    const share = Math.floor(maxParticles / Math.max(1, colorCount));
    const counts = countByColor(soa, colorCount);

    for (let c = 0; c < colorCount; c++) {
        const overShare = counts[c]! >= share;
        const nearCap = soa.count >= maxParticles - colorCount;
        const rate = overShare || nearCap ? emitPerColorPerSec * 0.2 : emitPerColorPerSec;
        emitAcc[c]! += rate * sliceSec;
        while (emitAcc[c]! >= 1 && soa.count < maxParticles) {
            emitAcc[c]! -= 1;
            if (overShare && counts[c]! >= share && nextRandom() > 0.25) continue;
            spawnParticle(state, c);
            counts[c]!++;
        }
    }
}

/**
 * Hole-mouth helpers (drain depth, column test).
 */
export { holeDrainYMax, isHoleColumnX, mpmEdgeY } from './holeMouth';

function particleAtHole(state: EmitDrainState, p: number): number {
    const { params, holeCenters, flow, soa } = state;
    const { n, holeRadiusCells, boundary } = params;
    const py = soa.posY[p]!;
    if (py > holeDrainYMax(n, boundary)) return -1;

    const { i: ci } = flow.cellAt(soa.posX[p]!, py);
    for (let h = 0; h < holeCenters.length; h++) {
        const di = ci - requireHoleCenter(holeCenters, h);
        if (di * di <= holeRadiusCells * holeRadiusCells) return h;
    }
    return -1;
}

function recordDrain(state: EmitDrainState, hole: number, particleColor: number): void {
    if (particleColor === hole) {
        state.ownDrainedByColor[hole]!++;
    } else {
        state.stealByColor[hole]!++;
    }
}

export function drainHoles(state: EmitDrainState, sliceSec: number): void {
    const { params, colorCount, drainAcc, soa } = state;
    const { drainPerColorPerSec } = params;
    for (let c = 0; c < colorCount; c++) {
        drainAcc[c]! += drainPerColorPerSec * sliceSec;
    }

    for (let p = soa.count - 1; p >= 0; p--) {
        const hole = particleAtHole(state, p);
        if (hole < 0) continue;
        if (drainAcc[hole]! < 1) continue;
        drainAcc[hole]! -= 1;
        recordDrain(state, hole, requireColor(soa.color, p, colorCount));
        swapRemove(soa, p);
    }
}
