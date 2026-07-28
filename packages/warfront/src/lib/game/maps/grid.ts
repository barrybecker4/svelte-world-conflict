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
