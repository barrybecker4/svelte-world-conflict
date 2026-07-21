export type GameStatus = 'PENDING' | 'ACTIVE' | 'COMPLETED';

export type AttrValue = 0 | 1 | 2;

export interface MatchwiseCard {
    id: string;
    count: AttrValue;
    glyph: AttrValue;
    hue: AttrValue;
    fill: AttrValue;
}

export interface MatchwiseSettings {
    showTriads: boolean;
}

export interface Player {
    slotIndex: number;
    name: string;
    color: string;
    isAI?: boolean;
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
}

export interface GameRecord {
    gameId: string;
    status: GameStatus;
    hostSlotIndex: number;
    maxPlayers: number;
    players: Player[];
    matchwise: MatchwiseGameState;
    createdAt: number;
    lastUpdateAt?: number;
    activity?: { at: number; message: string }[];
}

export interface OpenGameInfo {
    gameId: string;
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
