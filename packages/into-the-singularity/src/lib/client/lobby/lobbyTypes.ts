/**
 * Shared lobby types (used by lobbyApi and lobbyApiParsers).
 */

import type { GameConfiguration, PlayerSetup, PlayerSlot } from '$lib/game/types';

export interface LobbyGame {
    gameId: string;
    status: string;
    playerCount: number;
    maxPlayers: number;
    createdAt: number;
    players?: unknown[];
    pendingConfiguration?: unknown;
    [key: string]: unknown;
}

export interface GameCreatedPayload {
    playerSlots: PlayerSlot[];
    config: GameConfiguration;
    playerSetup: PlayerSetup;
}

export interface JoinGameResult {
    playerId: string;
    playerSlotIndex: number;
}

export interface CreateGameResult {
    gameId: string;
    playerId: string;
    playerSlotIndex: number;
}
