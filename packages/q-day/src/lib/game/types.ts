export type GamePhase = 'planning' | 'resolving' | 'won' | 'lost';

/** Stub co-op state for Phase 0 lobby plumbing. Real reducer lands in Phase 4. */
export interface QDayState {
    gameId: string;
    seed: number;
    sequence: number;
    epoch: number;
    quantumLevel: number;
    phase: GamePhase;
}

export interface Player {
    slotIndex: number;
    name: string;
    color: string;
    isAI: boolean;
    userId?: string | null;
}

export type GameStatus = 'PENDING' | 'ACTIVE' | 'COMPLETED';

export interface GameRecord {
    gameId: string;
    status: GameStatus;
    players: Player[];
    qDayState: QDayState;
    createdAt: number;
    lastMoveAt: number;
    lastUpdateAt: number;
    currentPlayerSlot: number;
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
