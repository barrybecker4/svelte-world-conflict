import { SPLASH_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { PaintMode } from '#lib/game/constants/gameConstants.js';
import type { SplashState } from '#lib/game/entities/gameTypes.js';
import {
    canPaintCell,
    cellIndex,
    createEmptyOccupancy,
    isSolid,
    packOccupancyBase64,
    unpackOccupancyBase64
} from '#lib/mpm/occupancy/index.js';
import { holeCentersForPlayers } from '#lib/game/simulation/arenaLayout.js';
import { recordPaintCue } from '#lib/game/simulation/matchCues.js';
import { getHostSim } from '#lib/game/simulation/simHost.js';

export function canPaintSplashCell(
    i: number,
    j: number,
    holeCenters: readonly number[],
    gridN: number = SPLASH_CONSTANTS.GRID_N
): boolean {
    return canPaintCell(
        i,
        j,
        gridN,
        SPLASH_CONSTANTS.GUTTER_CELLS,
        holeCenters,
        SPLASH_CONSTANTS.HOLE_RADIUS_CELLS,
        SPLASH_CONSTANTS.SPIGOT_HALF_WIDTH_CELLS,
        SPLASH_CONSTANTS.TOP_GUTTER_CELLS
    );
}

function costPerCell(mode: PaintMode): number {
    return mode === 'build'
        ? SPLASH_CONSTANTS.BUILD_COST_PER_CELL
        : SPLASH_CONSTANTS.DESTROY_COST_PER_CELL;
}

/**
 * Mutate occupancy cells; spend Power. Returns cells painted.
 * Build writes `builderId` (1-based compact player index); destroy clears to 0.
 */
export function paintOccupancyCells(
    occupancy: Uint8Array,
    seat: { power: number },
    mode: PaintMode,
    cells: number[],
    holeCenters: readonly number[],
    gridN: number = SPLASH_CONSTANTS.GRID_N,
    builderId: number = 1
): number {
    const costPer = costPerCell(mode);
    const owner = Math.max(1, Math.min(15, builderId | 0));
    let painted = 0;

    for (const flat of cells) {
        if (seat.power < costPer) break;
        const i = flat % gridN;
        const j = (flat / gridN) | 0;
        if (!canPaintSplashCell(i, j, holeCenters, gridN)) continue;
        const idx = cellIndex(i, j, gridN);
        if (mode === 'build') {
            if (isSolid(occupancy[idx]!)) continue;
            occupancy[idx] = owner;
        } else {
            if (!isSolid(occupancy[idx]!)) continue;
            occupancy[idx] = 0;
        }
        seat.power -= costPer;
        painted++;
    }
    return painted;
}

function builderIdForSlot(state: SplashState, slotIndex: number): number | null {
    const playerIndex = state.players.findIndex(p => p.slotIndex === slotIndex);
    return playerIndex >= 0 ? playerIndex + 1 : null;
}

/**
 * Apply one Paint stroke to a live occupancy buffer.
 * Owns Power spend, builder nibbles, paintMode, indicator, and paint SFX.
 * Does not pack occupancyB64. No-ops unless phase is playing.
 */
export function applyOccupancyPaint(
    state: SplashState,
    occupancy: Uint8Array,
    holeCenters: readonly number[],
    slotIndex: number,
    mode: PaintMode,
    cells: number[],
    gridN: number = state.settings.gridN
): number {
    if (state.phase !== 'playing') return 0;
    const seat = state.seats.find(s => s.slotIndex === slotIndex);
    const builderId = builderIdForSlot(state, slotIndex);
    if (!seat || seat.active === false || builderId == null) return 0;

    const painted = paintOccupancyCells(
        occupancy,
        seat,
        mode,
        cells,
        holeCenters,
        gridN,
        builderId
    );
    if (painted > 0 && cells.length > 0) {
        seat.paintMode = mode;
        seat.paintIndicator = {
            cell: cells[cells.length - 1]!,
            mode,
            active: true
        };
        recordPaintCue(state, mode, painted);
    }
    return painted;
}

/**
 * Paint stroke on SplashState: live host buffer when a SplashSim exists,
 * otherwise unpack/pack Occupancy B64. Host path packs Occupancy after the stroke.
 */
export function paintOnState(
    state: SplashState,
    slotIndex: number,
    mode: PaintMode,
    cells: number[]
): number {
    const sim = getHostSim(state);
    if (sim) {
        const painted = applyOccupancyPaint(
            state,
            sim.occupancy,
            sim.holeCenters,
            slotIndex,
            mode,
            cells,
            sim.params.n
        );
        if (painted > 0) {
            const packed = sim.packRenderSnapshot();
            state.fluid.occupancyB64 = packed.occupancyB64;
        }
        return painted;
    }

    const n = state.settings.gridN;
    const occ = state.fluid.occupancyB64
        ? unpackOccupancyBase64(state.fluid.occupancyB64, n)
        : createEmptyOccupancy(n);
    const holeCenters = holeCentersForPlayers(state.players.length, n);
    const painted = applyOccupancyPaint(
        state,
        occ,
        holeCenters,
        slotIndex,
        mode,
        cells,
        n
    );
    if (painted > 0) {
        state.fluid.occupancyB64 = packOccupancyBase64(occ);
    }
    return painted;
}
