import { WARFRONT_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { ArenaState } from '$lib/game/entities/gameTypes';
import { normalizeArenaWalkable, normalizeArenaWater } from '$lib/game/maps/normalizeArena';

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

/** Hard-block check (rocks/structures). Does not consider water. */
export function isCellWalkable(arena: ArenaState, col: number, row: number): boolean {
    if (!inBounds(arena, col, row)) return false;
    const grid = normalizeArenaWalkable(arena);
    return grid[cellIndex(arena, col, row)] === 1;
}

export function isWorldWalkable(arena: ArenaState, x: number, y: number): boolean {
    return isCellWalkable(arena, worldToCol(x), worldToRow(y));
}

export function isCellWater(arena: ArenaState, col: number, row: number): boolean {
    if (!inBounds(arena, col, row)) return false;
    const grid = normalizeArenaWater(arena);
    return grid[cellIndex(arena, col, row)] === 1;
}

export function isWorldWater(arena: ArenaState, x: number, y: number): boolean {
    return isCellWater(arena, worldToCol(x), worldToRow(y));
}

/** Dry land: walkable and not water. Structures and mines require land. */
export function isCellLand(arena: ArenaState, col: number, row: number): boolean {
    return isCellWalkable(arena, col, row) && !isCellWater(arena, col, row);
}

export function isWorldLand(arena: ArenaState, x: number, y: number): boolean {
    return isCellLand(arena, worldToCol(x), worldToRow(y));
}

/** Unit movement passability: hard blocks always fail; water needs canCrossWater. */
export function isCellPassable(arena: ArenaState, col: number, row: number, canCrossWater: boolean): boolean {
    if (!isCellWalkable(arena, col, row)) return false;
    if (isCellWater(arena, col, row) && !canCrossWater) return false;
    return true;
}

export function isWorldPassable(arena: ArenaState, x: number, y: number, canCrossWater: boolean): boolean {
    return isCellPassable(arena, worldToCol(x), worldToRow(y), canCrossWater);
}

/** Clamp a world position to arena bounds with a small margin. */
export function clampToArena(arena: ArenaState, x: number, y: number, margin = 8): { x: number; y: number } {
    return {
        x: Math.min(arena.width - margin, Math.max(margin, x)),
        y: Math.min(arena.height - margin, Math.max(margin, y))
    };
}

type CellPredicate = (arena: ArenaState, col: number, row: number) => boolean;

function findNearestMatching(
    arena: ArenaState,
    x: number,
    y: number,
    predicate: CellPredicate
): { x: number; y: number } {
    const startCol = worldToCol(x);
    const startRow = worldToRow(y);
    if (predicate(arena, startCol, startRow)) return { x, y };

    for (let radius = 1; radius < Math.max(arena.cols, arena.rows); radius++) {
        for (let dr = -radius; dr <= radius; dr++) {
            for (let dc = -radius; dc <= radius; dc++) {
                if (Math.max(Math.abs(dr), Math.abs(dc)) !== radius) continue;
                const col = startCol + dc;
                const row = startRow + dr;
                if (predicate(arena, col, row)) {
                    return { x: cellCenterX(col), y: cellCenterY(row) };
                }
            }
        }
    }
    return { x, y };
}

/** Spiral-search for the nearest hard-walkable cell (may be water). */
export function findNearestWalkable(arena: ArenaState, x: number, y: number): { x: number; y: number } {
    return findNearestMatching(arena, x, y, isCellWalkable);
}

/** Spiral-search for nearest dry land (structures / mines). */
export function findNearestLand(arena: ArenaState, x: number, y: number): { x: number; y: number } {
    return findNearestMatching(arena, x, y, isCellLand);
}

/** Spiral-search for nearest cell the unit can enter. */
export function findNearestPassable(
    arena: ArenaState,
    x: number,
    y: number,
    canCrossWater: boolean
): { x: number; y: number } {
    return findNearestMatching(arena, x, y, (a, c, r) => isCellPassable(a, c, r, canCrossWater));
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

/**
 * Paint cells within `halfWidth` of the segment (ax,ay)→(bx,by), including rounded ends.
 * Used for river spokes.
 */
export function paintCapsule(
    grid: ArrayLike<number> & { [n: number]: number },
    cols: number,
    rows: number,
    ax: number,
    ay: number,
    bx: number,
    by: number,
    halfWidth: number,
    value: 0 | 1
): void {
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const pad = halfWidth;
    const minCol = Math.max(0, worldToCol(Math.min(ax, bx) - pad));
    const maxCol = Math.min(cols - 1, worldToCol(Math.max(ax, bx) + pad));
    const minRow = Math.max(0, worldToRow(Math.min(ay, by) - pad));
    const maxRow = Math.min(rows - 1, worldToRow(Math.max(ay, by) + pad));
    const hw2 = halfWidth * halfWidth;

    for (let row = minRow; row <= maxRow; row++) {
        for (let col = minCol; col <= maxCol; col++) {
            const px = cellCenterX(col);
            const py = cellCenterY(row);
            let dist2: number;
            if (len2 < 1e-6) {
                const ex = px - ax;
                const ey = py - ay;
                dist2 = ex * ex + ey * ey;
            } else {
                let t = ((px - ax) * dx + (py - ay) * dy) / len2;
                t = Math.max(0, Math.min(1, t));
                const cx = ax + t * dx;
                const cy = ay + t * dy;
                const ex = px - cx;
                const ey = py - cy;
                dist2 = ex * ex + ey * ey;
            }
            if (dist2 <= hw2) {
                grid[row * cols + col] = value;
            }
        }
    }
}

/**
 * Paint an oriented rectangle centered at (cx, cy). `angle` is the long-axis direction
 * in radians; no rounded ends (unlike {@link paintCapsule}).
 */
export function paintOrientedRect(
    grid: ArrayLike<number> & { [n: number]: number },
    cols: number,
    rows: number,
    cx: number,
    cy: number,
    halfAlong: number,
    halfAcross: number,
    angle: number,
    value: 0 | 1
): void {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const pad = Math.hypot(halfAlong, halfAcross);
    const minCol = Math.max(0, worldToCol(cx - pad));
    const maxCol = Math.min(cols - 1, worldToCol(cx + pad));
    const minRow = Math.max(0, worldToRow(cy - pad));
    const maxRow = Math.min(rows - 1, worldToRow(cy + pad));

    for (let row = minRow; row <= maxRow; row++) {
        for (let col = minCol; col <= maxCol; col++) {
            const dx = cellCenterX(col) - cx;
            const dy = cellCenterY(row) - cy;
            const localAlong = dx * c + dy * s;
            const localAcross = -dx * s + dy * c;
            if (Math.abs(localAlong) <= halfAlong && Math.abs(localAcross) <= halfAcross) {
                grid[row * cols + col] = value;
            }
        }
    }
}

export { CELL as CELL_SIZE };
