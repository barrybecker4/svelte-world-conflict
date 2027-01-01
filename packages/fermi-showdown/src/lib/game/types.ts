export type GameStatus = 'PENDING' | 'ACTIVE' | 'COMPLETED';

export type Difficulty = 'easy' | 'medium' | 'hard';

export type FermiPhase = 'ANSWERING' | 'DISCUSSION' | 'REVEAL' | 'BETWEEN_ROUNDS' | 'GAME_OVER';

export interface Player {
    slotIndex: number;
    name: string;
    color: string;
    isAI?: boolean;
    userId?: string | null;
}

export interface Submission {
    guess: number;
    low: number;
    high: number;
    reasoning?: string;
    submittedAt: number;
}

export interface FermiQuestion {
    id: string;
    /**
     * Deck-building slot shared with other prompts that reuse the same illustration.
     * Defaults to `id` when omitted. All variants in a group compete for one shuffle slot.
     */
    variantGroup?: string;
    category: string;
    difficulty: Difficulty;
    prompt: string;
    truth: number;
    axisMin: number;
    axisMax: number;
    unit?: string;
    /** URL path for a static illustration (e.g. `/questions/${id}.png` under `static/questions/`). */
    image?: string;
    /** Alt text for `image`; when omitted, the UI uses `prompt`. */
    imageAlt?: string;
    /** Shown with the answer after reveal; stripped with `truth` before reveal in API responses. */
    answerExplanation?: string;
}

export type SubmissionWire =
    | Submission
    | { submitted: boolean; guess?: undefined; low?: undefined; high?: undefined; reasoning?: undefined };

export interface RoundBreakdown {
    roundIndex: number;
    bySlot: Record<
        string,
        {
            accuracy: number;
            /** Interval points (Winkler); kept as calibration for wire compat. */
            calibration: number;
            intervalWinklerLoss: number | null;
            total: number;
        }
    >;
}

export type FermiQuestionWithoutTruth = Omit<FermiQuestion, 'truth' | 'answerExplanation'>;

export interface FermiGameState {
    difficulty: Difficulty;
    totalRounds: number;
    /** Zero-based index of the current round question in this session */
    roundIndex: number;
    phase: FermiPhase;
    phaseStartedAt: number;
    phaseEndsAt: number;
    currentQuestion: (FermiQuestion | FermiQuestionWithoutTruth) | null;
    /** Slot index string -> submission */
    submissions: Record<string, Submission | SubmissionWire | undefined>;
    scores: Record<string, number>;
    lastRoundBreakdown: RoundBreakdown | null;
    questionDeckIds: string[];
    /** During DISCUSSION: occupying players who tapped "Ready to Reveal" (slot index string → true). */
    readyToRevealAck?: Record<string, true>;
    /** During REVEAL: occupying players who tapped "Ready to Continue" (slot index string → true). */
    revealDwellAck?: Record<string, true>;
}

export interface GameRecord {
    gameId: string;
    roomCode?: string;
    status: GameStatus;
    hostSlotIndex: number;
    maxPlayers: number;
    players: Player[];
    fermi: FermiGameState;
    createdAt: number;
    lastUpdateAt: number;
    activity?: { at: number; message: string }[];
    rematchGameId?: string;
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
    players?: Player[];
}

export interface OpenGamesList {
    games: OpenGameInfo[];
    lastUpdated: number;
}
