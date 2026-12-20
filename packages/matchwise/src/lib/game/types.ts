export type GameStatus = 'PENDING' | 'ACTIVE' | 'COMPLETED';

export type AttrValue = 0 | 1 | 2;

export type EndCondition = 'classic' | 'timed' | 'firstToN';

export type HintLevel = 'off' | 'pulse' | 'nudge' | 'partial' | 'reveal';

export type TimedSeconds = 180 | 300 | 600;

export type FirstToNTarget = 3 | 5 | 7 | 10;

export interface MatchwiseCard {
    id: string;
    count: AttrValue;
    glyph: AttrValue;
    hue: AttrValue;
    fill: AttrValue;
}

export interface MatchwiseSettings {
    endCondition: EndCondition;
    timedSeconds?: TimedSeconds;
    firstToN?: FirstToNTarget;
    hintLevel: HintLevel;
}

export interface Player {
    slotIndex: number;
    name: string;
    color: string;
    isAI?: boolean;
    /** Platform account id when the seat is a signed-in human. */
    userId?: string | null;
}

export interface MatchwiseClaimEvent {
    seq: number;
    slotIndex: number;
    cardIds: [string, string, string];
    valid: boolean;
    at: number;
    slotsBefore: (string | null)[];
}

export interface MatchwiseFoundMatch {
    cardIds: [string, string, string];
    at: number;
}

export interface MatchwiseGameState {
    settings: MatchwiseSettings;
    cardsById: Record<string, MatchwiseCard>;
    /** Board slots in grid order; null = empty slot awaiting a deal */
    visibleCardIds: (string | null)[];
    deckCardIds: string[];
    scores: Record<string, number>;
    /** Per-player count of successful (valid) claims. */
    validClaimsBySlot: Record<string, number>;
    /** Per-player count of invalid triad claims (includes attempts at score 0). */
    invalidClaimsBySlot: Record<string, number>;
    lastScorerSlot: number | null;
    winnerSlots: number[] | null;
    claimSeq: number;
    lastClaim: MatchwiseClaimEvent | null;
    /** Capped recent claim events (oldest first) for ordered animation catch-up. */
    recentClaims: MatchwiseClaimEvent[];
    foundMatchesBySlot: Record<string, MatchwiseFoundMatch[]>;
    /** Epoch ms when timed game ends; null if not timed. */
    endsAt: number | null;
    /** Valid-claim target for first-to-N; null if not that mode. */
    targetMatches: number | null;
}

export interface GameRecord {
    gameId: string;
    roomCode?: string;
    status: GameStatus;
    hostSlotIndex: number;
    maxPlayers: number;
    players: Player[];
    matchwise: MatchwiseGameState;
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
    players?: Player[];
}

export interface OpenGamesList {
    games: OpenGameInfo[];
    lastUpdated: number;
}
