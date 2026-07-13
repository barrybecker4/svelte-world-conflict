import { BOARD_SIZE, CENTER, letterValue, type Premium } from './constants';
import { isKnownWord } from './dictionary';
import { cloneBoard, isBoardEmpty } from './tiles';
import type { BoardCell, PlacementTile, PlayedWord, Tile } from './types';

export type PlacementOk = {
    ok: true;
    board: BoardCell[][];
    words: PlayedWord[];
    totalScore: number;
    usedTileIds: string[];
};

export type PlacementFail = { ok: false; reason: string; invalidWords?: string[] };

export type PlacementResult = PlacementOk | PlacementFail;

function inBounds(r: number, c: number): boolean {
    return r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE;
}

function cellLetter(board: BoardCell[][], r: number, c: number): string | null {
    return board[r]?.[c]?.letter ?? null;
}

function hasOrthogonalNeighbor(board: BoardCell[][], r: number, c: number): boolean {
    const dirs = [
        [0, 1],
        [0, -1],
        [1, 0],
        [-1, 0]
    ];
    for (const [dr, dc] of dirs) {
        if (cellLetter(board, r + dr, c + dc)) return true;
    }
    return false;
}

function extractWordThrough(
    board: BoardCell[][],
    r: number,
    c: number,
    dir: 'h' | 'v'
): { letters: string[]; cells: Array<{ r: number; c: number }> } {
    const dr = dir === 'v' ? 1 : 0;
    const dc = dir === 'h' ? 1 : 0;
    let sr = r;
    let sc = c;
    while (inBounds(sr - dr, sc - dc) && cellLetter(board, sr - dr, sc - dc)) {
        sr -= dr;
        sc -= dc;
    }
    const cells: Array<{ r: number; c: number }> = [];
    let cr = sr;
    let cc = sc;
    while (inBounds(cr, cc) && cellLetter(board, cr, cc)) {
        cells.push({ r: cr, c: cc });
        cr += dr;
        cc += dc;
    }
    return {
        letters: cells.map(cell => board[cell.r][cell.c].letter!),
        cells
    };
}

function scoreWord(
    board: BoardCell[][],
    premiums: Premium[][],
    cells: Array<{ r: number; c: number }>,
    newCells: Set<string>
): number {
    let wordMul = 1;
    let sum = 0;
    for (const { r, c } of cells) {
        const cell = board[r][c];
        let lv = letterValue(cell.letter!, cell.isBlank);
        const isNew = newCells.has(`${r},${c}`);
        if (isNew) {
            const prem = premiums[r][c];
            if (prem === 'DL') lv *= 2;
            if (prem === 'TL') lv *= 3;
            if (prem === 'DW') wordMul *= 2;
            if (prem === 'TW') wordMul *= 3;
        }
        sum += lv;
    }
    return sum * wordMul;
}

/**
 * Validate and score a placement. Returns a new board on success (does not mutate input).
 */
export function validateAndScorePlacement(
    board: BoardCell[][],
    premiums: Premium[][],
    rack: Tile[],
    placements: PlacementTile[],
    bingoBonus: number
): PlacementResult {
    if (placements.length === 0) {
        return { ok: false, reason: 'Place at least one tile' };
    }

    const seen = new Set<string>();
    for (const p of placements) {
        const key = `${p.row},${p.col}`;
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

    const newCells = new Set(placements.map(p => `${p.row},${p.col}`));
    const main = extractWordThrough(
        next,
        placements[0].row,
        placements[0].col,
        horizontal ? 'h' : 'v'
    );

    const wordsToScore: Array<{ cells: Array<{ r: number; c: number }> }> = [];
    if (main.letters.length >= 2) {
        wordsToScore.push({ cells: main.cells });
    }

    for (const p of placements) {
        const crossDir = horizontal ? 'v' : 'h';
        const cross = extractWordThrough(next, p.row, p.col, crossDir);
        if (cross.letters.length >= 2) {
            const key = cross.cells.map(c => `${c.r},${c.c}`).join('|');
            if (!wordsToScore.some(w => w.cells.map(c => `${c.r},${c.c}`).join('|') === key)) {
                wordsToScore.push({ cells: cross.cells });
            }
        }
    }

    if (wordsToScore.length === 0) {
        return { ok: false, reason: 'Placement must form a word of at least 2 letters' };
    }

    const invalidWords: string[] = [];
    const played: PlayedWord[] = [];
    let totalScore = 0;

    for (const w of wordsToScore) {
        const word = w.cells.map(c => next[c.r][c.c].letter!).join('');
        if (!isKnownWord(word)) {
            invalidWords.push(word);
            continue;
        }
        const score = scoreWord(next, premiums, w.cells, newCells);
        played.push({ word, score });
        totalScore += score;
    }

    if (invalidWords.length > 0) {
        return {
            ok: false,
            reason: `Invalid word${invalidWords.length > 1 ? 's' : ''}: ${invalidWords.join(', ')}`,
            invalidWords
        };
    }

    if (placements.length === 7) {
        totalScore += bingoBonus;
    }

    return {
        ok: true,
        board: next,
        words: played,
        totalScore,
        usedTileIds
    };
}
