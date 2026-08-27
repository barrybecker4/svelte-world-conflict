import { SplashSim } from '$lib/mpm/SplashSim';
import { SPLASH_CONSTANTS, streamSpeedSimParams } from '$lib/game/constants/gameConstants';
import type { PaintMode } from '$lib/game/constants/gameConstants';
import type { SplashState } from '$lib/game/entities/gameTypes';
import { unpackOccupancyBase64 } from '$lib/mpm/occupancy';
import { paintOccupancyCells } from '$lib/game/simulation/paintOccupancy';
import { pushPaintSfx } from '$lib/game/simulation/paintSfx';

const hostSims = new Map<string, SplashSim>();

function simKey(state: SplashState): string {
    if (!state.gameId) {
        throw new Error('SplashState.gameId is required for host sim');
    }
    return `splash:${state.gameId}`;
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

    const stream = streamSpeedSimParams(state.settings.spawnSpeed);
    sim = new SplashSim({
        colorCount: state.players.length,
        seed: state.rngSeed,
        params: {
            n: state.settings.gridN,
            maxParticles: state.settings.maxParticles,
            gutterCells: SPLASH_CONSTANTS.GUTTER_CELLS,
            topGutterCells: SPLASH_CONSTANTS.TOP_GUTTER_CELLS,
            holeRadiusCells: SPLASH_CONSTANTS.HOLE_RADIUS_CELLS,
            spigotHalfWidthCells: SPLASH_CONSTANTS.SPIGOT_HALF_WIDTH_CELLS,
            fixedSubsteps: SPLASH_CONSTANTS.FIXED_SUBSTEPS,
            spawnSpeed: stream.spawnSpeed,
            gravity: stream.gravity,
            dynamicViscosity: state.settings.viscosity,
            emitPerColorPerSec: stream.emitPerColorPerSec,
            drainPerColorPerSec: stream.drainPerColorPerSec
        }
    });

    if (state.fluid.occupancyB64) {
        const occ = unpackOccupancyBase64(state.fluid.occupancyB64, state.settings.gridN);
        sim.occupancy.set(occ);
    }
    for (let i = 0; i < state.players.length; i++) {
        sim.stealByColor[i] = state.players[i]?.stealVolume ?? 0;
        sim.ownDrainedByColor[i] = state.players[i]?.ownDrained ?? 0;
    }
    sim.rngState = state.rngState ?? state.rngSeed;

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
    mode: PaintMode,
    cells: number[]
): number {
    const seat = state.seats.find(s => s.slotIndex === slotIndex);
    if (!seat) return 0;
    const playerIndex = state.players.findIndex(p => p.slotIndex === slotIndex);
    if (playerIndex < 0) return 0;
    const painted = paintOccupancyCells(
        sim.occupancy,
        seat,
        mode,
        cells,
        sim.holeCenters,
        sim.params.n,
        playerIndex + 1
    );
    if (painted > 0 && cells.length > 0) {
        seat.paintMode = mode;
        seat.paintIndicator = {
            cell: cells[cells.length - 1]!,
            mode,
            active: true
        };
        pushPaintSfx(state, mode, painted);
    }
    return painted;
}
