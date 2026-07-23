import { WARFRONT_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { ArenaState } from '$lib/game/entities/gameTypes';
import { normalizeArenaWalkable } from '$lib/game/maps/normalizeArena';

const CELL = WARFRONT_CONSTANTS.CELL_SIZE;

export function worldToCol(x: number): number {
    return Math.floor(x / CELL);
}

export function worldToRow(y: number): number {
    return Math.floor(y / CELL);
}

export function cellCenterX(col: number): number {
    return col * CELL + CELL / 2;
}

export function cellCenterY(row: number): number {
    return row * CELL + CELL / 2;
}

export function cellIndex(arena: Pick<ArenaState, 'cols'>, col: number, row: number): number {
    return row * arena.cols + col;
}

export function inBounds(arena: Pick<ArenaState, 'cols' | 'rows'>, col: number, row: number): boolean {
    return col >= 0 && row >= 0 && col < arena.cols && row < arena.rows;
}

export function isCellWalkable(arena: ArenaState, col: number, row: number): boolean {
    if (!inBounds(arena, col, row)) return false;
    const grid = normalizeArenaWalkable(arena);
    return grid[cellIndex(arena, col, row)] === 1;
}

export function isWorldWalkable(arena: ArenaState, x: number, y: number): boolean {
    return isCellWalkable(arena, worldToCol(x), worldToRow(y));
}

/** Clamp a world position to arena bounds with a small margin. */
export function clampToArena(arena: ArenaState, x: number, y: number, margin = 8): { x: number; y: number } {
    return {
        x: Math.min(arena.width - margin, Math.max(margin, x)),
        y: Math.min(arena.height - margin, Math.max(margin, y))
    };
}

/** Spiral-search for the nearest walkable cell center from a world position. */
export function findNearestWalkable(arena: ArenaState, x: number, y: number): { x: number; y: number } {
    const startCol = worldToCol(x);
    const startRow = worldToRow(y);
    if (isCellWalkable(arena, startCol, startRow)) return { x, y };

    for (let radius = 1; radius < Math.max(arena.cols, arena.rows); radius++) {
        for (let dr = -radius; dr <= radius; dr++) {
            for (let dc = -radius; dc <= radius; dc++) {
                if (Math.max(Math.abs(dr), Math.abs(dc)) !== radius) continue;
                const col = startCol + dc;
                const row = startRow + dr;
                if (isCellWalkable(arena, col, row)) {
                    return { x: cellCenterX(col), y: cellCenterY(row) };
                }
            }
        }
    }
    return { x, y };
}

/** Mark all cells whose center lies within the circle as blocked (0) or walkable (1). */
export function paintCircle(
    walkable: ArrayLike<number> & { [n: number]: number },
    cols: number,
    rows: number,
    cx: number,
    cy: number,
    radius: number,
    value: 0 | 1
): void {
    const minCol = Math.max(0, worldToCol(cx - radius));
    const maxCol = Math.min(cols - 1, worldToCol(cx + radius));
    const minRow = Math.max(0, worldToRow(cy - radius));
    const maxRow = Math.min(rows - 1, worldToRow(cy + radius));
    const r2 = radius * radius;
    for (let row = minRow; row <= maxRow; row++) {
        for (let col = minCol; col <= maxCol; col++) {
            const dx = cellCenterX(col) - cx;
            const dy = cellCenterY(row) - cy;
            if (dx * dx + dy * dy <= r2) {
                walkable[row * cols + col] = value;
            }
        }
    }
}

/** Mark all cells whose center lies within the rect as blocked (0) or walkable (1). */
export function paintRect(
    walkable: ArrayLike<number> & { [n: number]: number },
    cols: number,
    rows: number,
    x: number,
    y: number,
    w: number,
    h: number,
    value: 0 | 1
): void {
    const minCol = Math.max(0, worldToCol(x));
    const maxCol = Math.min(cols - 1, worldToCol(x + w));
    const minRow = Math.max(0, worldToRow(y));
    const maxRow = Math.min(rows - 1, worldToRow(y + h));
    for (let row = minRow; row <= maxRow; row++) {
        for (let col = minCol; col <= maxCol; col++) {
            const ccx = cellCenterX(col);
            const ccy = cellCenterY(row);
            if (ccx >= x && ccx <= x + w && ccy >= y && ccy <= y + h) {
                walkable[row * cols + col] = value;
            }
        }
    }
}

export { CELL as CELL_SIZE };
