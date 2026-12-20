import type { CoopState } from '../core/coop/types';

export type { CoopState, CoopAction, CoopRole, CoopPhase } from '../core/coop/types';

/** Co-op migration state (pure core). */
export type QDayState = CoopState;

export interface Player {
    slotIndex: number;
    name: string;
    color: string;
    isAI: boolean;
    userId?: string | null;
    role?: string;
}

export type GameStatus = 'PENDING' | 'ACTIVE' | 'COMPLETED';

export interface GameRecord {
    gameId: string;
    roomCode?: string;
    status: GameStatus;
    players: Player[];
    qDayState: QDayState;
    createdAt: number;
    lastMoveAt: number;
    lastUpdateAt: number;
    currentPlayerSlot: number;
    hostSlotIndex?: number;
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
