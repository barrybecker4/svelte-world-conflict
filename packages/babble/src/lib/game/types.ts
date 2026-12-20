import type { PlayMode, Premium } from './constants';

export type GameStatus = 'PENDING' | 'ACTIVE' | 'COMPLETED';

export interface Player {
    slotIndex: number;
    name: string;
    color: string;
    isAI?: boolean;
    userId?: string | null;
}

/** Tile in bag or rack. Blank has letter ' '. */
export interface Tile {
    id: string;
    letter: string;
}

/** Draft placement waiting to be submitted. */
export interface DraftCell {
    tile: Tile;
    blankAs?: string;
}

/** Committed board cell. */
export interface BoardCell {
    letter: string | null;
    isBlank: boolean;
    tileId: string | null;
}

/** One newly placed tile in a move. */
export interface PlacementTile {
    row: number;
    col: number;
    tileId: string;
    /** Required when placing a blank; ignored otherwise. */
    blankAs?: string;
}

export interface PlayedWord {
    word: string;
    score: number;
}

/** One letter in a scored word (face value + optional premium on that cell). */
export interface LetterScoreTerm {
    value: number;
    letterMul: 1 | 2 | 3;
    /** Premium on the newly placed cell under this letter, if any. */
    premium: 'DL' | 'TL' | 'DW' | 'TW' | null;
}

/** Word-multiplier hit from a newly placed DW/TW cell. */
export interface WordMulFactor {
    mul: 2 | 3;
    premium: 'DW' | 'TW';
}

/** Per-word score breakdown for celebration FX. */
export interface WordScoreBreakdown {
    word: string;
    cells: Array<{ r: number; c: number }>;
    terms: LetterScoreTerm[];
    wordMuls: WordMulFactor[];
    score: number;
}

/** Full play reveal: words, new cells, bingo, total. */
export interface PlayScoreReveal {
    words: WordScoreBreakdown[];
    newCells: Array<{ r: number; c: number }>;
    bingo: boolean;
    totalScore: number;
}

export interface MoveRecord {
    slotIndex: number;
    kind: 'place' | 'pass' | 'exchange' | 'timeout';
    words?: PlayedWord[];
    score?: number;
    /** Present on place moves after score-FX landing; absent on older saves. */
    scoreReveal?: PlayScoreReveal;
    at: number;
}

/** How the game ended; drives end-of-game accounting UI. */
export type EndReason = 'went_out' | 'consecutive_passes' | 'no_legal_plays';

export interface EndgamePlayerAdjustment {
    slotIndex: number;
    /** Face value of tiles still on rack at end (blanks = 0). */
    rackPoints: number;
    /** Letters left on rack (' ' for blank). */
    rackLetters: string[];
    /** Score change from rack accounting. */
    scoreDelta: number;
    scoreBefore: number;
    scoreAfter: number;
}

export interface EndgameSummary {
    reason: EndReason;
    /** Slot that emptied their rack (went_out only). */
    wentOutSlot: number | null;
    /** Ending streak: how many were turn timeouts (consecutive_passes). */
    timeoutCount: number;
    /** Ending streak: how many were voluntary passes (consecutive_passes). */
    passCount: number;
    adjustments: EndgamePlayerAdjustment[];
}

export interface BabbleGameState {
    playMode: PlayMode;
    hintsEnabled: boolean;
    /** null = unlimited; turn mode only */
    turnSeconds: number | null;
    board: BoardCell[][];
    premiums: Premium[][];
    bag: Tile[];
    racks: Record<string, Tile[]>;
    scores: Record<string, number>;
    currentPlayerSlot: number;
    /** Epoch ms when current turn expires; null if unlimited / async */
    turnEndsAt: number | null;
    consecutivePasses: number;
    /** Async: numeric slot indexes that passed since last place/exchange */
    passedSinceLastPlay: number[];
    moveHistory: MoveRecord[];
    winners: number[] | null;
    /** Set when status becomes COMPLETED; null while active / older saves. */
    endSummary: EndgameSummary | null;
}

export interface GameRecord {
    gameId: string;
    roomCode?: string;
    status: GameStatus;
    hostSlotIndex: number;
    maxPlayers: number;
    players: Player[];
    babble: BabbleGameState;
    createdAt: number;
    lastUpdateAt: number;
    activity?: { at: number; message: string }[];
    /** Sibling game created for rematch; set on the completed source game. */
    rematchGameId?: string;
    /**
     * Seated slots that have entered a rematch lobby.
     * When every named human seat has arrived, the rematch auto-starts.
     */
    rematchArrivedSlots?: number[];
}

export interface OpenGameInfo {
    hostSlotIndex?: number;
    gameId: string;
    roomCode?: string;
    status: GameStatus;
    createdAt: number;
    playerCount: number;
    maxPlayers: number;
    playMode?: PlayMode;
    hintsEnabled?: boolean;
    turnSeconds?: number | null;
    players?: Player[];
}

export interface OpenGamesList {
    games: OpenGameInfo[];
    lastUpdated: number;
}
