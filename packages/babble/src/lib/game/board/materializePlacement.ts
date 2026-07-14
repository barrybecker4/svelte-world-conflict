import type { BoardCell, PlacementTile, Tile } from '../types';
import { cloneBoard } from './tiles';
import { cellKey, cellLetter, inBounds } from './geometry';

export type MaterializeOk = {
    ok: true;
    board: BoardCell[][];
    usedTileIds: string[];
};

export type MaterializeFail = { ok: false; reason: string };

export type MaterializeResult = MaterializeOk | MaterializeFail;

/** Validate tile ownership/bounds and write placements onto a cloned board. */
export function materializePlacement(
    board: BoardCell[][],
    rack: Tile[],
    placements: PlacementTile[]
): MaterializeResult {
    if (placements.length === 0) {
        return { ok: false, reason: 'Place at least one tile' };
    }

    const seen = new Set<string>();
    for (const p of placements) {
        const key = cellKey(p.row, p.col);
        if (seen.has(key)) return { ok: false, reason: 'Duplicate cell in placement' };
        seen.add(key);
        if (!inBounds(p.row, p.col)) return { ok: false, reason: 'Out of bounds' };
        if (cellLetter(board, p.row, p.col)) {
            return { ok: false, reason: 'Cell already occupied' };
        }
    }

    const rackById = new Map(rack.map(t => [t.id, t]));
    const usedTileIds: string[] = [];
    const next = cloneBoard(board);

    for (const p of placements) {
        const tile = rackById.get(p.tileId);
        if (!tile) return { ok: false, reason: 'Tile not on your rack' };
        if (usedTileIds.includes(p.tileId)) {
            return { ok: false, reason: 'Tile used more than once' };
        }
        usedTileIds.push(p.tileId);

        const isBlank = tile.letter === ' ';
        let letter: string;
        if (isBlank) {
            const as = (p.blankAs ?? '').toUpperCase();
            if (!/^[A-Z]$/.test(as)) {
                return { ok: false, reason: 'Blank tiles need a letter' };
            }
            letter = as;
        } else {
            letter = tile.letter;
        }

        next[p.row][p.col] = {
            letter,
            isBlank,
            tileId: tile.id
        };
    }

    return { ok: true, board: next, usedTileIds };
}
