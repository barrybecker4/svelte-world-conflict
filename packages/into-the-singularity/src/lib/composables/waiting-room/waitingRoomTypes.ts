import type { PendingGameConfiguration, PlayerRecord } from '$lib/game/types';

export interface WaitingRoomGame {
    status: string;
    players: PlayerRecord[];
    pendingConfiguration?: PendingGameConfiguration;
}

export interface WaitingRoomLeaveResult {
    error?: string;
}
