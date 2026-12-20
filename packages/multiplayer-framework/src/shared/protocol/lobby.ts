import type { BaseMessage } from './messages';

/** Fields merged when a lobby update sends a partial `pendingConfiguration`. */
export type LobbyPendingConfigurationFields = {
    playerSlots?: unknown;
    settings?: unknown;
};

export interface LobbyGameSummary<TPlayers = unknown, TConfig = unknown> {
    gameId: string;
    status: string;
    playerCount: number;
    maxPlayers: number;
    createdAt: number;
    hostSlotIndex?: number;
    players?: TPlayers[];
    pendingConfiguration?: TConfig;
    /** Short party room code when the lobby supports code join. */
    roomCode?: string;
}

export interface LobbyUpdateMessage<TPlayers = unknown, TConfig = unknown> extends BaseMessage {
    type: 'lobbyUpdate';
    event: 'gameCreated' | 'gameUpdated' | 'gameRemoved';
    gameId?: string;
    game?: LobbyGameSummary<TPlayers, TConfig>;
}
