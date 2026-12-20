export type AiDifficulty = 'easy' | 'medium' | 'hard';
export type PlayerRole = 'master' | 'guesser';
export type ScoringMode = 'traditional' | 'easy';
export type GameStatus = 'PENDING' | 'ACTIVE' | 'COMPLETED';
export type PegMark = 'black' | 'white' | 'none';

export type ColorIndex = number;

export interface Player {
    slotIndex: number;
    name: string;
    color: string;
    isAI: boolean;
    role: PlayerRole;
    aiDifficulty?: AiDifficulty;
    userId?: string | null;
}

export interface GameOptions {
    positions: number;
    numColors: number;
    scoringMode: ScoringMode;
    /** When true, Guessers can Validate a draft against prior black/white scores. */
    consistencyCheck: boolean;
    maxGuesses: number;
    autoScoreSeconds: number;
    aiThinkDelaySeconds: number;
}

export interface ScoreCounts {
    black: number;
    white: number;
}

export interface ScoredGuess {
    pegs: ColorIndex[];
    counts: ScoreCounts;
    /** Present when scoringMode is easy (and always stored server-side for consistency). */
    pegMarks: PegMark[];
    scoredAt: number;
}

export interface PendingGuess {
    pegs: ColorIndex[];
    submittedAt: number;
    scoreDeadlineAt: number;
}

export type GuesserStatus = 'active' | 'waiting_score' | 'eliminated' | 'solved';

export interface GuesserBoard {
    slotIndex: number;
    guesses: ScoredGuess[];
    pending: PendingGuess | null;
    status: GuesserStatus;
    /** Set when rows are redacted for another viewer: progress without pegs. */
    progress?: BoardProgress;
}

export interface BoardProgress {
    guessCount: number;
    last: ScoreCounts | null;
}

export interface CodeCrackerState {
    options: GameOptions;
    /** Color indices; length === positions. Empty until Master sets it. */
    secret: ColorIndex[];
    secretLocked: boolean;
    boards: GuesserBoard[];
    /** Guesser slot that won; null if ongoing or no-winner. */
    winnerSlotIndex: number | null;
    /** True when game completed with no solver. */
    noWinner: boolean;
    secretLockedAt: number | null;
}

export interface RematchPendingSlot {
    slotIndex: number;
    type: string;
    name?: string;
    reservedFor?: string;
    difficulty?: AiDifficulty;
}

export interface GameRecord {
    gameId: string;
    roomCode?: string;
    status: GameStatus;
    players: Player[];
    codeCracker: CodeCrackerState;
    createdAt: number;
    lastMoveAt: number;
    lastUpdateAt: number;
    /** Host / creator seat (usually Master at create). */
    hostSlotIndex: number;
    /** Master seat index (exactly one). */
    masterSlotIndex: number;
    rematchArrivedSlots?: number[];
    /** Completed games: set once someone starts a rematch, so the others can be told to join it. */
    rematchGameId?: string;
    /** Rematch lobbies: Open seats for absent peers (lobby Join + arrival gating). */
    pendingConfiguration?: {
        playerSlots: RematchPendingSlot[];
    };
}

export interface OpenGameInfo {
    hostSlotIndex?: number;
    gameId: string;
    roomCode?: string;
    status: string;
    createdAt: number;
    playerCount: number;
    maxPlayers: number;
    players?: Player[];
}

export interface OpenGamesList {
    games: OpenGameInfo[];
    lastUpdated: number;
}
