import type { PendingGameConfiguration, PlayerRecord } from '#lib/game/types.js';

export interface WaitingRoomGame {
    status: string;
    players: PlayerRecord[];
    pendingConfiguration?: PendingGameConfiguration;
}

export interface WaitingRoomLeaveResult {
    error?: string;
}
