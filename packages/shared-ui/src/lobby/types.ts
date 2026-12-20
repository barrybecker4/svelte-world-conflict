import type { BaseSlotInfo } from '../utils/slotUtils';

/** Interchangeable seats or a deliberate choice of a particular seat. */
export type JoinMode = 'single' | 'slots';

/** Minimal open-game row shape shared by Lobby and per-game OpenGamesManager implementations. */
export type LobbyGameRow = {
    gameId: string;
    roomCode?: string;
    playerCount: number;
    maxPlayers: number;
    createdAt: number;
    status?: string;
    creator?: string;
    players?: Array<{ slotIndex: number; name: string; isAI?: boolean; color?: string }>;
    pendingConfiguration?: Record<string, unknown>;
    gameType?: string;
    timeRemaining?: number;
    playerSlots?: Array<{ type: string; slotIndex: number; name?: string }>;
    settings?: Record<string, unknown>;
    hostSlotIndex?: number;
    scenarioTitle?: string;
    difficulty?: string;
};

export interface LobbyGamesManagerLike {
    games: { subscribe: (callback: (value: LobbyGameRow[]) => void) => () => void };
    loading: { subscribe: (callback: (value: boolean) => void) => () => void };
    error: { subscribe: (callback: (value: string | null) => void) => () => void };
    wsConnected?: { subscribe: (callback: (value: boolean) => void) => () => void };
    /** Set to a gameId while a join request is in flight. */
    joiningGameId?: { subscribe: (callback: (value: string | null) => void) => () => void };
    getSlotInfo: (game: LobbyGameRow, slotIndex: number) => BaseSlotInfo;
    /** Per-slot join for games where slot order matters. */
    joinGameInSlot?: (gameId: string, slotIndex: number) => void | Promise<void>;
    /** Single-button join for order-independent games. */
    joinGame?: (gameId: string) => void | Promise<void>;
    loadOpenGames?: () => void | Promise<unknown>;
    destroy?: () => void;
}
