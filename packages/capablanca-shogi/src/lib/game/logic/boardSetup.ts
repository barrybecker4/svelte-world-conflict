import type { Piece, PieceType, CSCState, CastlingRights } from '$lib/game/types';
import { BOARD_ROWS, BOARD_COLS, WHITE, BLACK } from '$lib/game/constants';

function shuffle<T>(arr: T[], rng: () => number): T[] {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

/**
 * Generates a random back-row arrangement satisfying:
 *  1. Bishops on opposite square colors (one even col, one odd col)
 *  2. King between the two Rooks
 * Returns an array of 10 PieceTypes for columns 0–9.
 */
export function randomBackRow(rng: () => number = Math.random): {
    pieces: PieceType[];
    kingCol: number;
    queensideRookCol: number;
    kingsideRookCol: number;
} {
    const cols = Array.from({ length: BOARD_COLS }, (_, i) => i);

    // Place bishops: one on even column, one on odd
    const evenCols = cols.filter((c) => c % 2 === 0);
    const oddCols = cols.filter((c) => c % 2 === 1);
    const bishop1Col = evenCols[Math.floor(rng() * evenCols.length)];
    const bishop2Col = oddCols[Math.floor(rng() * oddCols.length)];

    let remaining = cols.filter((c) => c !== bishop1Col && c !== bishop2Col);

    // Choose 3 positions from remaining for [Rook, King, Rook] such that King is between
    // the two Rooks. Pick 3 at random then sort.
    const rkPositions = shuffle(remaining, rng).slice(0, 3).sort((a, b) => a - b);
    const [queensideRookCol, kingCol, kingsideRookCol] = rkPositions;

    remaining = remaining.filter(
        (c) => c !== queensideRookCol && c !== kingCol && c !== kingsideRookCol
    );

    // Fill remaining 5 positions with Q, N, N, A, C randomly
    const rest = shuffle(['queen', 'knight', 'knight', 'archbishop', 'chancellor'] as PieceType[], rng);

    const placement: PieceType[] = new Array(BOARD_COLS).fill(null);
    placement[bishop1Col] = 'bishop';
    placement[bishop2Col] = 'bishop';
    placement[queensideRookCol] = 'rook';
    placement[kingCol] = 'king';
    placement[kingsideRookCol] = 'rook';
    for (let i = 0; i < remaining.length; i++) {
        placement[remaining[i]] = rest[i];
    }

    return { pieces: placement, kingCol, queensideRookCol, kingsideRookCol };
}

function emptyBoard(): (Piece | null)[][] {
    return Array.from({ length: BOARD_ROWS }, () => new Array(BOARD_COLS).fill(null));
}

const defaultCastlingRights = (): CastlingRights => ({ kingside: true, queenside: true });

export function createInitialState(gameId: string, rng: () => number = Math.random): CSCState {
    const board = emptyBoard();

    const { pieces, kingCol, queensideRookCol, kingsideRookCol } = randomBackRow(rng);

    // White back row (row 0), white pawns (row 1)
    for (let col = 0; col < BOARD_COLS; col++) {
        board[0][col] = { type: pieces[col], player: WHITE };
        board[1][col] = { type: 'pawn', player: WHITE };
    }

    // Black back row (row 7, mirrored = same piece layout), black pawns (row 6)
    for (let col = 0; col < BOARD_COLS; col++) {
        // Mirror: black's col 0 corresponds to white's col 9
        const mirroredCol = BOARD_COLS - 1 - col;
        board[7][col] = { type: pieces[mirroredCol], player: BLACK };
        board[6][col] = { type: 'pawn', player: BLACK };
    }

    // Black's king and rook cols are mirrored
    const blackKingCol = BOARD_COLS - 1 - kingCol;
    const blackQueensideRookCol = BOARD_COLS - 1 - kingsideRookCol;
    const blackKingsideRookCol = BOARD_COLS - 1 - queensideRookCol;

    return {
        gameId,
        board,
        currentPlayer: WHITE,
        captures: [[], []],
        castlingRights: [defaultCastlingRights(), defaultCastlingRights()],
        positionHistory: [],
        phase: 'playing',
        pendingPawnSquare: null,
        winner: null,
        initialKingCol: [kingCol, blackKingCol],
        initialRookCols: [
            [queensideRookCol, kingsideRookCol],
            [blackQueensideRookCol, blackKingsideRookCol]
        ]
    };
}
