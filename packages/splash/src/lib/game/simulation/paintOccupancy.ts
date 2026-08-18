import { SPLASH_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { PaintMode } from '$lib/game/constants/gameConstants';
import type { SplashState } from '$lib/game/entities/gameTypes';
import {
    canPaintCell,
    cellIndex,
    createEmptyOccupancy,
    packOccupancyBase64,
    unpackOccupancyBase64
} from '$lib/mpm/occupancy';
import { holeCentersForPlayers } from '$lib/game/simulation/arenaLayout';

export function canPaintSplashCell(
    i: number,
    j: number,
    holeCenters: readonly number[]
): boolean {
    return canPaintCell(
        i,
        j,
        SPLASH_CONSTANTS.GRID_N,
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

/** Mutate occupancy cells; spend Power. Returns cells painted. */
export function paintOccupancyCells(
    occupancy: Uint8Array,
    seat: { power: number },
    mode: PaintMode,
    cells: number[],
    holeCenters: readonly number[]
): number {
    const n = SPLASH_CONSTANTS.GRID_N;
    const costPer = costPerCell(mode);
    let painted = 0;

    for (const flat of cells) {
        if (seat.power < costPer) break;
        const i = flat % n;
        const j = (flat / n) | 0;
        if (!canPaintSplashCell(i, j, holeCenters)) continue;
        const idx = cellIndex(i, j, n);
        if (mode === 'build') {
            if (occupancy[idx] === 1) continue;
            occupancy[idx] = 1;
        } else {
            if (occupancy[idx] === 0) continue;
            occupancy[idx] = 0;
        }
        seat.power -= costPer;
        painted++;
    }
    return painted;
}

export function applyPaintToOccupancyState(
    state: SplashState,
    slotIndex: number,
    mode: PaintMode,
    cells: number[]
): void {
    const seat = state.seats.find(s => s.slotIndex === slotIndex);
    if (!seat) return;
    const n = SPLASH_CONSTANTS.GRID_N;
    const occ = state.fluid.occupancyB64
        ? unpackOccupancyBase64(state.fluid.occupancyB64, n)
        : createEmptyOccupancy(n);
    const holeCenters = holeCentersForPlayers(state.players.length, n);
    paintOccupancyCells(occ, seat, mode, cells, holeCenters);
    state.fluid.occupancyB64 = packOccupancyBase64(occ);
}
