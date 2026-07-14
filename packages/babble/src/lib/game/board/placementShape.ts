import { CENTER } from '../constants';
import type { BoardCell, PlacementTile } from '../types';
import { cellKey, cellLetter, hasOrthogonalNeighbor, isBoardEmpty } from './geometry';

export type ShapeOk = { ok: true; horizontal: boolean };
export type ShapeFail = { ok: false; reason: string };
export type ShapeResult = ShapeOk | ShapeFail;

/** Require single row/column, contiguity, center (first) or connection (later). */
export function validatePlacementShape(
    board: BoardCell[][],
    next: BoardCell[][],
    placements: PlacementTile[]
): ShapeResult {
    const rows = [...new Set(placements.map(p => p.row))];
    const cols = [...new Set(placements.map(p => p.col))];
    const horizontal = rows.length === 1;
    const vertical = cols.length === 1;
    if (!horizontal && !vertical) {
        return { ok: false, reason: 'Tiles must be in a single row or column' };
    }

    const emptyBefore = isBoardEmpty(board);
    if (emptyBefore) {
        const coversCenter = placements.some(p => p.row === CENTER && p.col === CENTER);
        if (!coversCenter) {
            return { ok: false, reason: 'First word must cover the center star' };
        }
    } else if (!placements.some(p => hasOrthogonalNeighbor(board, p.row, p.col))) {
        return { ok: false, reason: 'Must connect to existing tiles' };
    }

    if (horizontal) {
        const r = rows[0];
        const minC = Math.min(...placements.map(p => p.col));
        const maxC = Math.max(...placements.map(p => p.col));
        for (let c = minC; c <= maxC; c++) {
            if (!cellLetter(next, r, c)) {
                return { ok: false, reason: 'Tiles must form a contiguous word' };
            }
        }
    } else {
        const c = cols[0];
        const minR = Math.min(...placements.map(p => p.row));
        const maxR = Math.max(...placements.map(p => p.row));
        for (let r = minR; r <= maxR; r++) {
            if (!cellLetter(next, r, c)) {
                return { ok: false, reason: 'Tiles must form a contiguous word' };
            }
        }
    }

    return { ok: true, horizontal };
}

export function newCellKeys(placements: PlacementTile[]): Set<string> {
    return new Set(placements.map(p => cellKey(p.row, p.col)));
}
