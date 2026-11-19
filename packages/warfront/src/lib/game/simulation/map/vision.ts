import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import { effectiveUnitStats } from '#lib/game/research/researchEffects.js';
import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
import { isStructureComplete } from '#lib/game/simulation/entityHelpers.js';
import { cellCenterX, cellCenterY, worldToCol, worldToRow } from '#lib/game/maps/grid.js';
import { areAllied } from '#lib/game/teams/teams.js';

export interface VisionGrid {
    cols: number;
    rows: number;
    /** 1 = currently visible to the viewer. */
    visible: Uint8Array;
}

/**
 * Client-side fog support: which cells the given player currently sees.
 * Terrain and mines are always visible; this grid gates enemy entity rendering.
 * Vision is shared across teammates.
 */
export function computeVision(state: WarfrontState, viewerSlot: number): VisionGrid {
    const cols = state.arena.cols;
    const rows = state.arena.rows;
    const visible = new Uint8Array(cols * rows);

    const reveal = (x: number, y: number, range: number) => {
        const minCol = Math.max(0, worldToCol(x - range));
        const maxCol = Math.min(cols - 1, worldToCol(x + range));
        const minRow = Math.max(0, worldToRow(y - range));
        const maxRow = Math.min(rows - 1, worldToRow(y + range));
        const r2 = range * range;
        for (let row = minRow; row <= maxRow; row++) {
            const cy = cellCenterY(row);
            for (let col = minCol; col <= maxCol; col++) {
                const cx = cellCenterX(col);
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
        if (!areAllied(state, unit.owner, viewerSlot)) continue;
        reveal(
            unit.x,
            unit.y,
            effectiveUnitStats(unit.type, state.research[unit.owner]?.unlocked ?? []).visionRange
        );
    }
    for (const id of Object.keys(state.structures)) {
        const s = state.structures[id]!;
        if (!areAllied(state, s.owner, viewerSlot) || !isStructureComplete(s)) continue;
        reveal(s.x, s.y, STRUCTURE_TYPES[s.type].visionRange);
    }

    return { cols, rows, visible };
}

export function isPointVisible(grid: VisionGrid, x: number, y: number): boolean {
    const col = worldToCol(x);
    const row = worldToRow(y);
    if (col < 0 || row < 0 || col >= grid.cols || row >= grid.rows) return false;
    return grid.visible[row * grid.cols + col] === 1;
}
