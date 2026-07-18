import { WARFRONT_CONSTANTS } from '$lib/game/constants/gameConstants';
import { STRUCTURE_TYPES } from '$lib/game/constants/structureTypes';
import { UNIT_TYPES } from '$lib/game/constants/unitTypes';
import type { StructureState, WarfrontState } from '$lib/game/entities/gameTypes';
import { isStructureComplete } from '$lib/game/simulation/entityHelpers';

const CELL = WARFRONT_CONSTANTS.CELL_SIZE;

export interface VisionGrid {
    cols: number;
    rows: number;
    /** 1 = currently visible to the viewer. */
    visible: Uint8Array;
}

/**
 * Client-side fog support: which cells the given player currently sees.
 * Terrain and mines are always visible; this grid gates enemy entity rendering.
 */
export function computeVision(state: WarfrontState, viewerSlot: number): VisionGrid {
    const cols = state.arena.cols;
    const rows = state.arena.rows;
    const visible = new Uint8Array(cols * rows);

    const reveal = (x: number, y: number, range: number) => {
        const minCol = Math.max(0, Math.floor((x - range) / CELL));
        const maxCol = Math.min(cols - 1, Math.floor((x + range) / CELL));
        const minRow = Math.max(0, Math.floor((y - range) / CELL));
        const maxRow = Math.min(rows - 1, Math.floor((y + range) / CELL));
        const r2 = range * range;
        for (let row = minRow; row <= maxRow; row++) {
            const cy = row * CELL + CELL / 2;
            for (let col = minCol; col <= maxCol; col++) {
                const cx = col * CELL + CELL / 2;
                const dx = cx - x;
                const dy = cy - y;
                if (dx * dx + dy * dy <= r2) {
                    visible[row * cols + col] = 1;
                }
            }
        }
    };

    for (const id of Object.keys(state.units)) {
        const unit = state.units[id]!;
        if (unit.owner !== viewerSlot) continue;
        reveal(unit.x, unit.y, UNIT_TYPES[unit.type].visionRange);
    }
    for (const id of Object.keys(state.structures)) {
        const s = state.structures[id]!;
        if (s.owner !== viewerSlot || !isStructureComplete(s)) continue;
        reveal(s.x, s.y, STRUCTURE_TYPES[s.type].visionRange);
    }

    return { cols, rows, visible };
}

export function isPointVisible(grid: VisionGrid, x: number, y: number): boolean {
    const col = Math.floor(x / CELL);
    const row = Math.floor(y / CELL);
    if (col < 0 || row < 0 || col >= grid.cols || row >= grid.rows) return false;
    return grid.visible[row * grid.cols + col] === 1;
}

/** Ghost memory of enemy structures the viewer has seen. */
export interface StructureGhost {
    id: string;
    type: StructureState['type'];
    owner: number;
    x: number;
    y: number;
}
