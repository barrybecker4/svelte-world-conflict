/**
 * Lobby API helpers - fetch games, join, create (extracted from +page.svelte for testability)
 */

import { readResponseJsonLoose } from '#lib/client/http/readResponseJson.js';
import { getErrorMessageFromJson } from '#lib/utils/apiResponse.js';
import { validateGameId } from '#lib/utils/gameId.js';
import type { PlayerSetup } from '#lib/game/types.js';
import {
    parseGamesListResponse,
    mergeOptimisticGame,
    parseJoinResponse,
    getCompanyNameFromPayload,
    parseCreateGameResponse
} from './lobbyApiParsers';
import type { LobbyGame, GameCreatedPayload, JoinGameResult, CreateGameResult } from './lobbyTypes';

export type { LobbyGame, GameCreatedPayload, JoinGameResult, CreateGameResult } from './lobbyTypes';

/**
 * Sort games by creation time (newest first)
 */
export function sortGamesByCreatedAt<T extends { createdAt?: number }>(games: T[]): T[] {
    const copy = [...games];
    copy.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
    return copy;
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
        const data = await readResponseJsonLoose(response);
        if (data === null) {
            if (!response.ok) {
                return { games: [], error: `Failed to load games (${response.status})` };
            }
            return { games: [], error: 'Invalid JSON from games list' };
        }
        if (!response.ok) {
            return {
                games: [],
                error: getErrorMessageFromJson(data) ?? `Failed to load games (${response.status})`
            };
        }
        const games = parseGamesListResponse(data);
        const merged = mergeOptimisticGame(games, optimisticGame);
        const sorted = sortGamesByCreatedAt(merged);
        return { games: sorted, error: null };
    } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to load games';
        return { games: [], error: message };
    }
}

/**
 * Join a game. Throws on error. Returns playerId and playerSlotIndex.
 */
export async function joinGame(
    gameId: string,
    playerName: string,
    playerSetup: PlayerSetup,
    slotIndex?: number
): Promise<JoinGameResult> {
    const displayName = playerName || 'Player';
    const url = `/api/game/${gameId}/join`;
    const body: Record<string, unknown> = { playerName: displayName, playerSetup };
    if (slotIndex !== undefined) {
        body.slotIndex = slotIndex;
    }
    const options = {
        method: 'POST' as const,
        headers: { 'Content-Type': 'application/json' as const },
        body: JSON.stringify(body)
    };
    const response = await fetch(url, options);
    const data = await readResponseJsonLoose(response);
    if (!response.ok) {
        throw new Error(getErrorMessageFromJson(data) ?? 'Failed to join game');
    }
    if (data === null) {
        throw new Error('Invalid JSON from join game');
    }
    return parseJoinResponse(data, slotIndex);
}

/**
 * Create a new game. Throws on error. Returns gameId, playerId, playerSlotIndex.
 */
export async function createGame(payload: GameCreatedPayload): Promise<CreateGameResult> {
    const companyName = getCompanyNameFromPayload(payload);
    const url = '/api/game/new';
    const options = {
        method: 'POST' as const,
        headers: { 'Content-Type': 'application/json' as const },
        body: JSON.stringify({
            playerName: companyName,
            playerSetup: payload.playerSetup,
            config: payload.config,
            playerSlots: payload.playerSlots
        })
    };
    const response = await fetch(url, options);
    const data = await readResponseJsonLoose(response);
    if (!response.ok) {
        throw new Error(getErrorMessageFromJson(data) ?? 'Failed to create game');
    }
    if (data === null) {
        throw new Error('Invalid JSON from create game');
    }
    const parsed = parseCreateGameResponse(data);
    if (!validateGameId(parsed.gameId)) {
        throw new Error(`Invalid game ID format: ${parsed.gameId || '(empty)'}`);
    }
    return parsed;
}
