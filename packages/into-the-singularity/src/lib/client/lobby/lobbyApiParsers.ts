/**
 * Parsers and response helpers for lobby API (Five Lines refactor).
 */

import { isRecord } from '#lib/utils/apiResponse.js';
import type { LobbyGame, JoinGameResult, CreateGameResult, GameCreatedPayload } from './lobbyTypes';

export function parseGamesListResponse(data: unknown): LobbyGame[] {
    if (!isRecord(data)) return [];
    if (!Array.isArray(data.games)) return [];
    return data.games as LobbyGame[];
}

export function mergeOptimisticGame(games: LobbyGame[], optimisticGame: LobbyGame | undefined): LobbyGame[] {
    if (!optimisticGame) return games;
    const hasOptimistic = games.some(game => game.gameId === optimisticGame.gameId);
    if (hasOptimistic) return games;
    return [optimisticGame, ...games];
}

export function parseJoinResponse(data: unknown, slotIndex?: number): JoinGameResult {
    if (!isRecord(data)) throw new Error('Invalid join response');
    let playerId: string;
    if (typeof data.playerId === 'string') {
        playerId = data.playerId;
    } else if (typeof data.playerSlotIndex === 'number') {
        playerId = String(data.playerSlotIndex);
    } else {
        playerId = '';
    }
    const playerSlotIndex = typeof data.playerSlotIndex === 'number' ? data.playerSlotIndex : (slotIndex ?? 0);
    return { playerId, playerSlotIndex };
}

export function getCompanyNameFromPayload(payload: GameCreatedPayload): string {
    const companyName = payload?.playerSetup?.companyName;
    if (!companyName) return 'Player';
    const trimmed = String(companyName).trim();
    if (!trimmed) return 'Player';
    return trimmed;
}

export function parseCreateGameResponse(data: unknown): CreateGameResult {
    if (!isRecord(data)) throw new Error('Invalid create game response');
    const gameId = typeof data.gameId === 'string' ? data.gameId : '';
    const playerSlotIndex = typeof data.playerSlotIndex === 'number' ? data.playerSlotIndex : 0;
    const playerId = typeof data.playerId === 'string' ? data.playerId : '';
    const status = typeof data.status === 'string' ? data.status : undefined;
    const gameState = data.gameState;
    const roomCode = typeof data.roomCode === 'string' ? data.roomCode : undefined;
    return { gameId, roomCode, playerId, playerSlotIndex, status, gameState };
}
