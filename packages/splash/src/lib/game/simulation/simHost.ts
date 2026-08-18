import { SplashSim } from '$lib/mpm/SplashSim';
import { SPLASH_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { SplashState } from '$lib/game/entities/gameTypes';
import {
    canPaintCell,
    cellIndex,
    createEmptyOccupancy,
    packOccupancyBase64,
    unpackOccupancyBase64
} from '$lib/mpm/occupancy';

const hostSims = new Map<string, SplashSim>();

function simKey(state: SplashState): string {
    return `splash:${state.rngSeed}:${state.players.map(p => p.slotIndex).join(',')}`;
}

export function clearHostSim(state: SplashState): void {
    hostSims.delete(simKey(state));
}

export function getHostSim(state: SplashState): SplashSim | undefined {
    return hostSims.get(simKey(state));
}

export function ensureHostSim(state: SplashState): SplashSim {
    const key = simKey(state);
    let sim = hostSims.get(key);
    if (sim) return sim;

    sim = new SplashSim({
        colorCount: state.players.length,
        seed: state.rngSeed,
        params: {
            n: SPLASH_CONSTANTS.GRID_N,
            maxParticles: SPLASH_CONSTANTS.MAX_PARTICLES,
            gutterCells: SPLASH_CONSTANTS.GUTTER_CELLS,
            topGutterCells: SPLASH_CONSTANTS.TOP_GUTTER_CELLS,
            holeRadiusCells: SPLASH_CONSTANTS.HOLE_RADIUS_CELLS,
            spigotHalfWidthCells: SPLASH_CONSTANTS.SPIGOT_HALF_WIDTH_CELLS,
            fixedSubsteps: SPLASH_CONSTANTS.FIXED_SUBSTEPS,
            spawnSpeed: state.settings.spawnSpeed,
            dynamicViscosity: state.settings.viscosity,
            emitPerColorPerSec: SPLASH_CONSTANTS.EMIT_PER_COLOR_PER_SEC,
            drainPerColorPerSec: SPLASH_CONSTANTS.DRAIN_PER_COLOR_PER_SEC
        }
    });

    if (state.fluid.occupancyB64) {
        const occ = unpackOccupancyBase64(state.fluid.occupancyB64, SPLASH_CONSTANTS.GRID_N);
        sim.occupancy.set(occ);
    }
    for (let i = 0; i < state.players.length; i++) {
        sim.stealByColor[i] = state.players[i]?.stealVolume ?? 0;
        sim.ownDrainedByColor[i] = state.players[i]?.ownDrained ?? 0;
    }
    sim.rngState = state.rngState || state.rngSeed;

    hostSims.set(key, sim);
    return sim;
}

export function syncScoresFromSim(state: SplashState, sim: SplashSim): void {
    for (let i = 0; i < state.players.length; i++) {
        const p = state.players[i];
        if (!p) continue;
        p.stealVolume = sim.stealByColor[i] ?? 0;
        p.ownDrained = sim.ownDrainedByColor[i] ?? 0;
    }
    state.rngState = sim.rngState;
}

export function applyPaintToSim(
    state: SplashState,
    sim: SplashSim,
    slotIndex: number,
    mode: 'build' | 'destroy',
    cells: number[]
): number {
    const seat = state.seats.find(s => s.slotIndex === slotIndex);
    if (!seat) return 0;

    const n = SPLASH_CONSTANTS.GRID_N;
    const costPer =
        mode === 'build'
            ? SPLASH_CONSTANTS.BUILD_COST_PER_CELL
            : SPLASH_CONSTANTS.DESTROY_COST_PER_CELL;
    const holeCenters = sim.holeCenters;
    let painted = 0;

    for (const flat of cells) {
        if (seat.power < costPer) break;
        const i = flat % n;
        const j = (flat / n) | 0;
        if (
            !canPaintCell(
                i,
                j,
                n,
                SPLASH_CONSTANTS.GUTTER_CELLS,
                holeCenters,
                SPLASH_CONSTANTS.HOLE_RADIUS_CELLS,
                SPLASH_CONSTANTS.SPIGOT_HALF_WIDTH_CELLS,
                SPLASH_CONSTANTS.TOP_GUTTER_CELLS
            )
        ) {
            continue;
        }
        const idx = cellIndex(i, j, n);
        if (mode === 'build') {
            if (sim.occupancy[idx] === 1) continue;
            sim.occupancy[idx] = 1;
        } else {
            if (sim.occupancy[idx] === 0) continue;
            sim.occupancy[idx] = 0;
        }
        seat.power -= costPer;
        painted++;
    }
    return painted;
}

/** Room clients: apply paint to occupancy bitset in state.fluid without MPM. */
export function applyPaintToOccupancyState(
    state: SplashState,
    slotIndex: number,
    mode: 'build' | 'destroy',
    cells: number[]
): void {
    const seat = state.seats.find(s => s.slotIndex === slotIndex);
    if (!seat) return;
    const n = SPLASH_CONSTANTS.GRID_N;
    const costPer =
        mode === 'build'
            ? SPLASH_CONSTANTS.BUILD_COST_PER_CELL
            : SPLASH_CONSTANTS.DESTROY_COST_PER_CELL;

    let occ = state.fluid.occupancyB64
        ? unpackOccupancyBase64(state.fluid.occupancyB64, n)
        : createEmptyOccupancy(n);
    const holeCenters = holeCentersForPlayers(state.players.length, n);

    for (const flat of cells) {
        if (seat.power < costPer) break;
        const i = flat % n;
        const j = (flat / n) | 0;
        if (
            !canPaintCell(
                i,
                j,
                n,
                SPLASH_CONSTANTS.GUTTER_CELLS,
                holeCenters,
                SPLASH_CONSTANTS.HOLE_RADIUS_CELLS,
                SPLASH_CONSTANTS.SPIGOT_HALF_WIDTH_CELLS,
                SPLASH_CONSTANTS.TOP_GUTTER_CELLS
            )
        ) {
            continue;
        }
        const idx = cellIndex(i, j, n);
        if (mode === 'build') {
            if (occ[idx] === 1) continue;
            occ[idx] = 1;
        } else {
            if (occ[idx] === 0) continue;
            occ[idx] = 0;
        }
        seat.power -= costPer;
    }

    state.fluid.occupancyB64 = packOccupancyBase64(occ);
}

export function holeCentersForPlayers(colorCount: number, n: number): number[] {
    const gutter = SPLASH_CONSTANTS.GUTTER_CELLS;
    const usable = n - 2 * gutter;
    const centers: number[] = [];
    for (let c = 0; c < colorCount; c++) {
        const t = (c + 0.5) / colorCount;
        const i = Math.round(gutter + t * usable);
        centers.push(Math.max(gutter, Math.min(n - 1 - gutter, i)));
    }
    return centers;
}
