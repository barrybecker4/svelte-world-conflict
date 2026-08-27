import { SPLASH_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { PaintMode } from '$lib/game/constants/gameConstants';
import type { SplashState } from '$lib/game/entities/gameTypes';
import {
    canPaintCell,
    cellIndex,
    createEmptyOccupancy,
    isSolid,
    packOccupancyBase64,
    unpackOccupancyBase64
} from '$lib/mpm/occupancy';
import { holeCentersForPlayers } from '$lib/game/simulation/arenaLayout';
import { pushPaintSfx } from '$lib/game/simulation/paintSfx';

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

export function applyPaintToOccupancyState(
    state: SplashState,
    slotIndex: number,
    mode: PaintMode,
    cells: number[]
): number {
    const seat = state.seats.find(s => s.slotIndex === slotIndex);
    const builderId = builderIdForSlot(state, slotIndex);
    if (!seat || builderId == null) return 0;
    const n = state.settings.gridN;
    const occ = state.fluid.occupancyB64
        ? unpackOccupancyBase64(state.fluid.occupancyB64, n)
        : createEmptyOccupancy(n);
    const holeCenters = holeCentersForPlayers(state.players.length, n);
    const painted = paintOccupancyCells(occ, seat, mode, cells, holeCenters, n, builderId);
    state.fluid.occupancyB64 = packOccupancyBase64(occ);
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
