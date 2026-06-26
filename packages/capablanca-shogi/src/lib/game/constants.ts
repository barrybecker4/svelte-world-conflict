export const BOARD_ROWS = 8;
export const BOARD_COLS = 10;

/** White = player 0 (bottom), Black = player 1 (top) */
export const WHITE: 0 = 0;
export const BLACK: 1 = 1;

/** White back rank row index */
export const WHITE_BACK_ROW = 0;
/** Black back rank row index */
export const BLACK_BACK_ROW = 7;
/** White pawns start row */
export const WHITE_PAWN_ROW = 1;
/** Black pawns start row */
export const BLACK_PAWN_ROW = 6;

/** Far rank for white pawns (triggers pawn-replace) */
export const WHITE_FAR_RANK = 7;
/** Far rank for black pawns (triggers pawn-replace) */
export const BLACK_FAR_RANK = 0;

export const PLAYER_COLORS: [string, string] = ['#e2c084', '#4a7c59'];

export const FILE_LABELS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
export const RANK_LABELS = ['1', '2', '3', '4', '5', '6', '7', '8'];

/** Fischer Random castling destinations (same as standard chess on the inner 8 files). */
export const CASTLE_KING_QUEENSIDE = 2; // c-file
export const CASTLE_ROOK_QUEENSIDE = 3; // d-file
export const CASTLE_KING_KINGSIDE = 6; // g-file
export const CASTLE_ROOK_KINGSIDE = 5; // f-file

/** Pieces a pawn may promote to (standard chess rules — no king, no pawn). */
export const PROMOTABLE_PIECES = [
    'queen', 'chancellor', 'archbishop', 'rook', 'bishop', 'knight'
] as const;
