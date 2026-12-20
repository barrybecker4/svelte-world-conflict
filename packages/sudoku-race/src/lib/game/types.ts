import type { CellValidationState } from './validation';
import type { Difficulty, GridSize, MistakeLimit, PlayMode, SudokuPhase } from './constants';

export type GameStatus = 'PENDING' | 'ACTIVE' | 'COMPLETED';

export interface Player {
    slotIndex: number;
    name: string;
    color: string;
    isAI?: boolean;
    /** Platform account id when the seat is a signed-in human. */
    userId?: string | null;
}

export interface SlotProgress {
    filledPercent: number;
    finished: boolean;
    finishedAt?: number;
    rank?: number;
}

/** Live collaborative contribution summary (correct credited cells only). */
export interface ContributionWire {
    percent: number;
    cellCount: number;
}

export interface SudokuSettings {
    playMode: PlayMode;
    difficulty: Difficulty;
    gridSize: GridSize;
    allowValidation: boolean;
    /** Same as allowValidation: explain wrong cells via row/column/box conflicts. */
    showValidationReasons: boolean;
    allowPencilMarks: boolean;
    /** Private free-text scratch notes on empty cells (client-only). */
    allowCellNotes: boolean;
    /** Max incorrect guesses per seat; 0 = unlimited. */
    mistakeLimit: MistakeLimit;
}

export interface SudokuGameState {
    settings: SudokuSettings;
    phase: SudokuPhase;
    startedAt: number;
    puzzleSeed: number;
    givens: number[][];
    /** Server-only — stripped before API responses. */
    solution?: number[][];
    /** Competitive mode: per-player boards. */
    boardsBySlot?: Record<string, number[][]>;
    /** Competitive: validation highlights per slot (private). */
    validationBySlot?: Record<string, CellValidationState[][]>;
    /** Competitive: progress summary for all slots. */
    progressBySlot?: Record<string, SlotProgress>;
    finishedAtBySlot?: Record<string, number>;
    winnerSlotIndex?: number;
    /** Collaborative mode: shared board. */
    sharedBoard?: number[][];
    sharedValidation?: CellValidationState[][];
    /** Collaborative: credited slot index per cell (-1 = uncredited). Parallel to sharedBoard. */
    enteredBySlot?: number[][];
    /** Collaborative: live contribution % by slot (API wire; computed at redact time). */
    contributionBySlot?: Record<string, ContributionWire>;
    finishedAt?: number;
    /** Incorrect guesses counted per seat (solution-compared). */
    mistakesBySlot?: Record<string, number>;
    /** Timestamp when a seat hit the mistake limit. */
    failedAtBySlot?: Record<string, number>;
}

export interface GameRecord {
    gameId: string;
    roomCode?: string;
    status: GameStatus;
    hostSlotIndex: number;
    maxPlayers: number;
    players: Player[];
    sudoku: SudokuGameState;
    createdAt: number;
    lastUpdateAt: number;
    activity?: { at: number; message: string }[];
    /** Sibling game created for rematch; set on the completed source game. */
    rematchGameId?: string;
    /**
     * Seated slots that have entered a rematch lobby.
     * When every named seat has arrived, the rematch auto-starts.
     */
    rematchArrivedSlots?: number[];
}

export interface OpenGameInfo {
    hostSlotIndex?: number;
    gameId: string;
    roomCode?: string;
    status: string;
    createdAt: number;
    playerCount: number;
    maxPlayers: number;
    playMode?: PlayMode;
    difficulty?: Difficulty;
    gridSize?: GridSize;
    allowValidation?: boolean;
    showValidationReasons?: boolean;
    allowPencilMarks?: boolean;
    allowCellNotes?: boolean;
    mistakeLimit?: MistakeLimit;
    players?: Player[];
}

export interface OpenGamesList {
    games: OpenGameInfo[];
    lastUpdated: number;
}

export type BoardWire = number[][] | null;

export interface ProgressWire {
    filledPercent: number;
    finished: boolean;
    finishedAt?: number;
    rank?: number;
}

export interface RedactedSudokuState {
    settings: SudokuSettings;
    phase: SudokuPhase;
    startedAt: number;
    puzzleSeed: number;
    givens: number[][];
    solution?: number[][];
    boardsBySlot?: Record<string, BoardWire>;
    validationBySlot?: Record<string, CellValidationState[][] | null>;
    progressBySlot?: Record<string, ProgressWire>;
    finishedAtBySlot?: Record<string, number>;
    winnerSlotIndex?: number;
    sharedBoard?: number[][];
    sharedValidation?: CellValidationState[][] | null;
    enteredBySlot?: number[][];
    /** Collaborative: live contribution % by slot (server-computed; same for all seats). */
    contributionBySlot?: Record<string, ContributionWire>;
    finishedAt?: number;
    mistakesBySlot?: Record<string, number>;
    failedAtBySlot?: Record<string, number>;
    myBoard?: number[][];
    myValidation?: CellValidationState[][] | null;
}

export interface RedactedGameRecord extends Omit<GameRecord, 'sudoku'> {
    sudoku: RedactedSudokuState;
}
