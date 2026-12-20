export type PieceType = 'king' | 'queen' | 'rook' | 'bishop' | 'knight' | 'archbishop' | 'chancellor' | 'pawn';

/** 0 = White (bottom, moves up), 1 = Black (top, moves down) */
export type Player = 0 | 1;

export interface Piece {
    type: PieceType;
    player: Player;
}

export interface CastlingRights {
    kingside: boolean;
    queenside: boolean;
}

export type GamePhase = 'playing' | 'pawn_replace' | 'completed';

/**
 * Board is board[row][col], 8 rows × 10 cols.
 * row 0 = rank 1 = White's back rank.
 * row 7 = rank 8 = Black's back rank.
 * col 0 = file a ... col 9 = file j.
 */
export interface CSCState {
    gameId: string;
    board: (Piece | null)[][];
    currentPlayer: Player;
    /** piece types in each player's hand (available to drop) */
    captures: [PieceType[], PieceType[]];
    castlingRights: [CastlingRights, CastlingRights];
    /** FEN-like position strings for threefold-repetition detection */
    positionHistory: string[];
    phase: GamePhase;
    /** set when phase === 'pawn_replace': [row, col] of the promoted pawn */
    pendingPawnSquare: [number, number] | null;
    winner: Player | 'draw' | null;
    /** initial king column per player — needed for castling logic */
    initialKingCol: [number, number];
    /** [queensideRookCol, kingsideRookCol] per player */
    initialRookCols: [[number, number], [number, number]];
}

export type AiDifficulty = 'easy' | 'medium' | 'hard';

export interface Player_ {
    slotIndex: number;
    name: string;
    color: string;
    isAI: boolean;
    aiDifficulty?: AiDifficulty;
    userId?: string;
}

export type GameStatus = 'PENDING' | 'ACTIVE' | 'COMPLETED';

export interface GameRecord {
    gameId: string;
    roomCode?: string;
    status: GameStatus;
    players: Player_[];
    gameState: CSCState;
    createdAt: number;
    lastMoveAt: number;
    /** Optimistic-concurrency version for lobby join / pending saves. */
    lastUpdateAt: number;
    currentPlayerSlot: number;
    hostSlotIndex?: 0 | 1;
    rematchGameId?: string;
    rematchArrivedSlots?: number[];
}

export interface OpenGameInfo {
    gameId: string;
    roomCode?: string;
    status: string;
    createdAt: number;
    playerCount: number;
    maxPlayers: number;
    players?: Player_[];
    hostSlotIndex?: 0 | 1;
}

export interface OpenGamesList {
    games: OpenGameInfo[];
    lastUpdated: number;
}
