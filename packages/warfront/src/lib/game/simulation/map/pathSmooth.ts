import type { ArenaState } from '#lib/game/entities/gameTypes.js';
import { cellCenterX, cellCenterY, hasWorldClearance, isCellPassable } from '#lib/game/maps/grid.js';

/** String-pulling: drop intermediate cells when a straight line is clear. */
export function smoothPath(
    arena: ArenaState,
    cells: Array<{ col: number; row: number }>,
    canCrossWater: boolean,
    unitRadius = 0
): Array<{ col: number; row: number }> {
    if (cells.length <= 2) return cells;
    const result: Array<{ col: number; row: number }> = [cells[0]!];
    let anchor = 0;
    for (let i = 2; i < cells.length; i++) {
        if (!lineClear(arena, cells[anchor]!, cells[i]!, canCrossWater, unitRadius)) {
            result.push(cells[i - 1]!);
            anchor = i - 1;
        }
    }
    result.push(cells[cells.length - 1]!);
    return result;
}

/** Supercover line walk between cell centers; true when every touched cell is passable. */
export function lineClear(
    arena: ArenaState,
    a: { col: number; row: number },
    b: { col: number; row: number },
    canCrossWater: boolean,
    unitRadius = 0
): boolean {
    let x0 = a.col;
    let y0 = a.row;
    const x1 = b.col;
    const y1 = b.row;
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;

    for (;;) {
        if (!cellReachable(arena, x0, y0, canCrossWater, unitRadius)) return false;
        if (x0 === x1 && y0 === y1) return true;
        const e2 = 2 * err;
        if (e2 > -dy) {
            // Check the orthogonal neighbors crossed on diagonal steps.
            if (e2 < dx && !cellReachable(arena, x0 + sx, y0, canCrossWater, unitRadius)) return false;
            err -= dy;
            x0 += sx;
        }
        if (e2 < dx) {
            if (e2 > -dy && !cellReachable(arena, x0, y0 + sy, canCrossWater, unitRadius)) {
                return false;
            }
            err += dx;
            y0 += sy;
        }
    }
}

function cellReachable(
    arena: ArenaState,
    col: number,
    row: number,
    canCrossWater: boolean,
    unitRadius: number
): boolean {
    if (!isCellPassable(arena, col, row, canCrossWater)) return false;
    if (unitRadius <= 0) return true;
    return hasWorldClearance(arena, cellCenterX(col), cellCenterY(row), unitRadius, canCrossWater);
}
