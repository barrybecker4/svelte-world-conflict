/**
 * Lobby API helpers - fetch games, join, create (extracted from +page.svelte for testability)
 */

import { getErrorMessageFromJson, isRecord } from '$lib/utils/apiResponse';
import { validateGameId } from '$lib/utils/gameId';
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

/**
 * Sort games by creation time (newest first)
 */
export function sortGamesByCreatedAt<T extends { createdAt?: number }>(games: T[]): T[] {
    const now = Date.now();
    return [...games].sort((a, b) => now - (a.createdAt || 0) - (now - (b.createdAt || 0)));
}

/**
 * Fetch games list from API. Returns games and error. Caller manages state.
 */
export async function fetchGamesList(optimisticGame?: LobbyGame): Promise<{
    games: LobbyGame[];
    error: string | null;
}> {
    try {
        const response = await fetch('/api/game/list');
        const data: unknown = await response.json().catch(() => null);
        let loadedGames: LobbyGame[] =
            isRecord(data) && Array.isArray(data.games) ? (data.games as LobbyGame[]) : [];
        if (optimisticGame && !loadedGames.some(x => x.gameId === optimisticGame.gameId)) {
            loadedGames = [optimisticGame, ...loadedGames];
        }
        return { games: sortGamesByCreatedAt(loadedGames), error: null };
    } catch (err) {
        return {
            games: [],
            error: err instanceof Error ? err.message : 'Failed to load games'
        };
    }
}

/**
 * Join a game. Throws on error. Returns playerId and playerSlotIndex.
 */
export async function joinGame(
    gameId: string,
    slotIndex: number,
    playerName: string,
    playerSetup: PlayerSetup
): Promise<JoinGameResult> {
    const name = playerName || 'Player';
    const response = await fetch(`/api/game/${gameId}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerName: name, playerSetup, slotIndex })
    });

    const data: unknown = await response.json().catch(() => null);
    if (!response.ok) {
        throw new Error(getErrorMessageFromJson(data) ?? 'Failed to join game');
    }
    if (!isRecord(data)) throw new Error('Invalid join response');

    const playerId =
        typeof data.playerId === 'string'
            ? data.playerId
            : typeof data.playerSlotIndex === 'number'
              ? String(data.playerSlotIndex)
              : '';
    const resultSlotIndex = typeof data.playerSlotIndex === 'number' ? data.playerSlotIndex : slotIndex;

    return { playerId, playerSlotIndex: resultSlotIndex };
}

/**
 * Create a new game. Throws on error. Returns gameId, playerId, playerSlotIndex.
 */
export async function createGame(payload: GameCreatedPayload): Promise<CreateGameResult> {
    const companyName =
        payload?.playerSetup?.companyName && String(payload.playerSetup.companyName).trim()
            ? String(payload.playerSetup.companyName).trim()
            : 'Player';

    const response = await fetch('/api/game/new', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            playerName: companyName,
            playerSetup: payload.playerSetup,
            config: payload.config,
            playerSlots: payload.playerSlots
        })
    });

    const data: unknown = await response.json().catch(() => null);
    if (!response.ok) {
        throw new Error(getErrorMessageFromJson(data) ?? 'Failed to create game');
    }
    if (!isRecord(data)) throw new Error('Invalid create game response');

    const gameId = typeof data.gameId === 'string' ? data.gameId : '';
    const playerSlotIndex = typeof data.playerSlotIndex === 'number' ? data.playerSlotIndex : 0;
    const playerId = typeof data.playerId === 'string' ? data.playerId : '';

    if (!validateGameId(gameId)) {
        throw new Error(`Invalid game ID format: ${gameId || '(empty)'}`);
    }

    return { gameId, playerId, playerSlotIndex };
}
