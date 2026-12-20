export type GameStatus = 'PENDING' | 'ACTIVE' | 'COMPLETED';

export type BogglePhase = 'PLAYING' | 'RESULTS';

export interface Player {
    slotIndex: number;
    name: string;
    color: string;
    isAI?: boolean;
    userId?: string | null;
}

export interface WordResult {
    word: string;
    length: number;
    points: number;
    valid: boolean;
    duplicate: boolean;
    reason?: string;
}

export interface SlotBreakdown {
    words: WordResult[];
    roundPoints: number;
}

export interface RoundBreakdown {
    bySlot: Record<string, SlotBreakdown>;
    duplicateWords: string[];
}

export interface PuzzleWord {
    word: string;
    length: number;
    points: number;
}

export type WordsWire = string[] | { wordCount: number };

export interface BoggleGameState {
    /** Defaults to 4 for games created before board-size config existed. */
    boardSize?: number;
    roundDurationMs: number;
    phase: BogglePhase;
    phaseStartedAt: number;
    phaseEndsAt: number;
    grid: string[][];
    diceSeed: number;
    wordsBySlot: Record<string, string[]>;
    scores: Record<string, number>;
    breakdown: RoundBreakdown | null;
    allPuzzleWords: PuzzleWord[] | null;
    /** Set after daily round stats are recorded (when results are scored). */
    roundStatsRecorded?: boolean;
}

export interface GameRecord {
    gameId: string;
    roomCode?: string;
    status: GameStatus;
    hostSlotIndex: number;
    maxPlayers: number;
    players: Player[];
    boggle: BoggleGameState;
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
    roundDurationMinutes?: number;
    boardSize?: number;
    players?: Player[];
}

export interface OpenGamesList {
    games: OpenGameInfo[];
    lastUpdated: number;
}
