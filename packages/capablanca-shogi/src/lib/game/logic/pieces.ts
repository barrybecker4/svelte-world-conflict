import type { Piece, Player } from '#lib/game/types.js';
import { BOARD_ROWS, BOARD_COLS } from '#lib/game/constants.js';

type Board = (Piece | null)[][];
type Sq = [number, number];

function inBounds(row: number, col: number): boolean {
    return row >= 0 && row < BOARD_ROWS && col >= 0 && col < BOARD_COLS;
}

/** Slide in a direction until blocked; stops before own piece, lands on enemy */
function slide(board: Board, row: number, col: number, player: Player, dr: number, dc: number): Sq[] {
    const result: Sq[] = [];
    let r = row + dr;
    let c = col + dc;
    while (inBounds(r, c)) {
        const target = board[r][c];
        if (target === null) {
            result.push([r, c]);
        } else {
            if (target.player !== player) result.push([r, c]);
            break;
        }
        r += dr;
        c += dc;
    }
    return result;
}

/** Single-step in a direction; optional: jump to captures, block own pieces */
function step(board: Board, row: number, col: number, player: Player, dr: number, dc: number): Sq[] {
    const r = row + dr;
    const c = col + dc;
    if (!inBounds(r, c)) return [];
    const target = board[r][c];
    if (target !== null && target.player === player) return [];
    return [[r, c]];
}

export function rookTargets(board: Board, row: number, col: number, player: Player): Sq[] {
    return [
        ...slide(board, row, col, player, 1, 0),
        ...slide(board, row, col, player, -1, 0),
        ...slide(board, row, col, player, 0, 1),
        ...slide(board, row, col, player, 0, -1)
    ];
}

export function bishopTargets(board: Board, row: number, col: number, player: Player): Sq[] {
    return [
        ...slide(board, row, col, player, 1, 1),
        ...slide(board, row, col, player, 1, -1),
        ...slide(board, row, col, player, -1, 1),
        ...slide(board, row, col, player, -1, -1)
    ];
}

const KNIGHT_DELTAS: [number, number][] = [
    [-2, -1],
    [-2, 1],
    [-1, -2],
    [-1, 2],
    [1, -2],
    [1, 2],
    [2, -1],
    [2, 1]
];

export function knightTargets(board: Board, row: number, col: number, player: Player): Sq[] {
    return KNIGHT_DELTAS.flatMap(([dr, dc]) => step(board, row, col, player, dr, dc));
}

export function queenTargets(board: Board, row: number, col: number, player: Player): Sq[] {
    return [...rookTargets(board, row, col, player), ...bishopTargets(board, row, col, player)];
}

/** Archbishop = Bishop + Knight */
export function archbishopTargets(board: Board, row: number, col: number, player: Player): Sq[] {
    return [...bishopTargets(board, row, col, player), ...knightTargets(board, row, col, player)];
}

/** Chancellor = Rook + Knight */
export function chancellorTargets(board: Board, row: number, col: number, player: Player): Sq[] {
    return [...rookTargets(board, row, col, player), ...knightTargets(board, row, col, player)];
}

const KING_DELTAS: [number, number][] = [
    [-1, -1],
    [-1, 0],
    [-1, 1],
    [0, -1],
    [0, 1],
    [1, -1],
    [1, 0],
    [1, 1]
];

/** King moves — does not include castling (handled in castling.ts) */
export function kingTargets(board: Board, row: number, col: number, player: Player): Sq[] {
    return KING_DELTAS.flatMap(([dr, dc]) => step(board, row, col, player, dr, dc));
}

/** Pawn move and capture targets (no en passant) */
export function pawnTargets(board: Board, row: number, col: number, player: Player): Sq[] {
    const dir = player === 0 ? 1 : -1; // white moves up (+row), black moves down (-row)
    const startRow = player === 0 ? 1 : 6;
    const result: Sq[] = [];

    // Forward 1
    const r1 = row + dir;
    if (inBounds(r1, col) && board[r1][col] === null) {
        result.push([r1, col]);
        // Forward 2 from starting row
        const r2 = row + 2 * dir;
        if (row === startRow && inBounds(r2, col) && board[r2][col] === null) {
            result.push([r2, col]);
        }
    }

    // Diagonal captures
    for (const dc of [-1, 1]) {
        const rc = row + dir;
        const cc = col + dc;
        if (inBounds(rc, cc) && board[rc][cc] !== null && board[rc][cc]!.player !== player) {
            result.push([rc, cc]);
        }
    }

    return result;
}

/** Returns all pseudo-legal targets for a piece (no castling) */
export function pieceTargets(board: Board, row: number, col: number): Sq[] {
    const piece = board[row][col];
    if (!piece) return [];
    const { type, player } = piece;
    switch (type) {
        case 'king':
            return kingTargets(board, row, col, player);
        case 'queen':
            return queenTargets(board, row, col, player);
        case 'rook':
            return rookTargets(board, row, col, player);
        case 'bishop':
            return bishopTargets(board, row, col, player);
        case 'knight':
            return knightTargets(board, row, col, player);
        case 'archbishop':
            return archbishopTargets(board, row, col, player);
        case 'chancellor':
            return chancellorTargets(board, row, col, player);
        case 'pawn':
            return pawnTargets(board, row, col, player);
    }
}

/**
 * Returns all squares attacked by a player (for castling check-through detection).
 * This includes all squares a piece could move to, including squares with own pieces.
 */
export function allAttackedSquares(board: Board, attackingPlayer: Player): Set<string> {
    const attacked = new Set<string>();
    for (let r = 0; r < BOARD_ROWS; r++) {
        for (let c = 0; c < BOARD_COLS; c++) {
            const piece = board[r][c];
            if (!piece || piece.player !== attackingPlayer) continue;
            const targets = pieceTargets(board, r, c);
            for (const [tr, tc] of targets) {
                attacked.add(`${tr},${tc}`);
            }
            // King also attacks squares with own pieces (for "through check" detection)
            if (piece.type === 'king') {
                for (const [dr, dc] of KING_DELTAS) {
                    const nr = r + dr;
                    const nc = c + dc;
                    if (inBounds(nr, nc)) attacked.add(`${nr},${nc}`);
                }
            }
        }
    }
    return attacked;
}

/** Finds the king's position for a player */
export function findKing(board: Board, player: Player): Sq | null {
    for (let r = 0; r < BOARD_ROWS; r++) {
        for (let c = 0; c < BOARD_COLS; c++) {
            const p = board[r][c];
            if (p && p.type === 'king' && p.player === player) return [r, c];
        }
    }
    return null;
}
