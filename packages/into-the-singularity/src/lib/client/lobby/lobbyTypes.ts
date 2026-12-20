/**
 * Shared lobby types (used by lobbyApi and lobbyApiParsers).
 */

import type { GameConfiguration, PlayerSetup, PlayerSlot } from '#lib/game/types.js';

export interface LobbyGame {
    gameId: string;
    roomCode?: string;
    status: string;
    playerCount: number;
    maxPlayers: number;
    createdAt: number;
    players?: Array<{ slotIndex: number; name: string; isAI?: boolean }>;
    pendingConfiguration?: Record<string, unknown>;
    playerSlots?: Array<{ type: string; slotIndex: number; name?: string }>;
    settings?: Record<string, unknown>;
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
    roomCode?: string;
    playerId: string;
    playerSlotIndex: number;
    status?: string;
    gameState?: unknown;
}
