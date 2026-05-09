/**
 * Lobby state helpers: fetch games, merge optimistic updates, submit join/create.
 */

import { goto } from '$app/navigation';
import {
    fetchGamesList,
    joinGame,
    createGame,
    sortGamesByCreatedAt,
    type GameCreatedPayload,
    type LobbyGame
} from '$lib/client/lobby/lobbyApi';

/**
 * Merge GET /api/game/list results with games already on the client (e.g. from WebSocket).
 * The list endpoint can lag KV briefly; without this, a fetch can overwrite a live lobby row.
 */
export function mergeFetchedLobbyGamesWithExisting(current: LobbyGame[], fetched: LobbyGame[]): LobbyGame[] {
    if (!current.length) {
        return sortGamesByCreatedAt(fetched);
    }
    const fetchedIds = new Set(fetched.map(g => g.gameId));
    const extra = current.filter(g => !fetchedIds.has(g.gameId) && g.status === 'PENDING');
    return sortGamesByCreatedAt([...fetched, ...extra]);
}
import { getCompanyNameFromPayload } from '$lib/client/lobby/lobbyApiParsers';
import { saveGameCreator, savePlayerSetupDraft } from '$lib/client/stores/clientStorage';
import type { PlayerSetup } from '$lib/game/types';
import type { LobbyUpdateMessage } from 'multiplayer-framework/shared';
import { logger } from 'multiplayer-framework/shared';

export type { LobbyGame, GameCreatedPayload };

export async function fetchGamesForLobby(optimisticGame?: LobbyGame): Promise<{
    games: LobbyGame[];
    error: string | null;
}> {
    const result = await fetchGamesList(optimisticGame);
    return { games: result.games, error: result.error };
}

export function getOptimisticGameFromMessage(message?: LobbyUpdateMessage): LobbyGame | undefined {
    if (!message || message.event !== 'gameCreated' || !message.game) {
        return undefined;
    }
    return message.game as LobbyGame;
}

export function isGameCreatedMessage(message?: LobbyUpdateMessage | null): boolean {
    return getOptimisticGameFromMessage(message ?? undefined) !== undefined;
}

export function mergeOptimisticIntoGames(currentGames: LobbyGame[], optimisticGame: LobbyGame): LobbyGame[] {
    const alreadyHas = currentGames.some(game => game.gameId === optimisticGame.gameId);
    if (alreadyHas) {
        return currentGames;
    }
    return sortGamesByCreatedAt([optimisticGame, ...currentGames]);
}

export function getGameUpdatedFromMessage(message?: LobbyUpdateMessage): LobbyGame | undefined {
    if (!message || message.event !== 'gameUpdated' || !message.game) {
        return undefined;
    }
    return message.game as LobbyGame;
}

export function getGameRemovedIdFromMessage(message?: LobbyUpdateMessage): string | undefined {
    if (!message || message.event !== 'gameRemoved' || !message.gameId) {
        return undefined;
    }
    return message.gameId;
}

/**
 * Replace a lobby row when a pending game changes; drop rows that are no longer open (not PENDING).
 */
export function mergeGameUpdateIntoGames(currentGames: LobbyGame[], updated: LobbyGame): LobbyGame[] {
    if (updated.status !== 'PENDING') {
        return currentGames.filter(g => g.gameId !== updated.gameId);
    }
    const idx = currentGames.findIndex(g => g.gameId === updated.gameId);
    if (idx === -1) {
        return sortGamesByCreatedAt([updated, ...currentGames]);
    }
    const copy = [...currentGames];
    const prev = copy[idx];
    const next: LobbyGame = { ...prev, ...updated };
    if (updated.players === undefined) {
        next.players = prev.players;
    }
    if (updated.pendingConfiguration === undefined) {
        next.pendingConfiguration = prev.pendingConfiguration;
    }
    if (updated.playerCount === undefined) {
        next.playerCount = prev.playerCount;
    }
    if (updated.maxPlayers === undefined) {
        next.maxPlayers = prev.maxPlayers;
    }
    copy[idx] = next;
    return sortGamesByCreatedAt(copy);
}

function getErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof Error) {
        return error.message;
    }
    return fallback;
}

type CreatorInfo = {
    playerId: string;
    playerSlotIndex: number;
    playerName: string;
    isCreator: boolean;
};

function buildCreatorInfo(
    playerId: string,
    playerSlotIndex: number,
    playerName: string,
    isCreator: boolean
): CreatorInfo {
    return { playerId, playerSlotIndex, playerName, isCreator };
}

async function saveCreatorAndGoto(gameId: string, creatorInfo: CreatorInfo, path: string): Promise<void> {
    saveGameCreator(gameId, creatorInfo);
    await goto(path);
}

export async function submitJoinGame(
    gameId: string,
    slotIndex: number,
    playerName: string,
    playerSetup: PlayerSetup
): Promise<{ error: string | null }> {
    try {
        const result = await joinGame(gameId, slotIndex, playerName, playerSetup);
        const displayName = playerName || 'Player';
        const creatorInfo = buildCreatorInfo(result.playerId, result.playerSlotIndex, displayName, false);
        await saveCreatorAndGoto(gameId, creatorInfo, `/game/${gameId}`);
        return { error: null };
    } catch (error) {
        logger.error('Failed to join game:', error);
        const message = getErrorMessage(error, 'Failed to join game');
        return { error: message };
    }
}

export async function submitCreateGame(payload: GameCreatedPayload): Promise<{ error: string | null }> {
    try {
        const result = await createGame(payload);
        const companyName = getCompanyNameFromPayload(payload);
        savePlayerSetupDraft(payload.playerSetup);
        const creatorInfo = buildCreatorInfo(result.playerId, result.playerSlotIndex, companyName, true);
        await saveCreatorAndGoto(result.gameId, creatorInfo, `/game/${result.gameId}`);
        return { error: null };
    } catch (error) {
        logger.error('Failed to create game:', error);
        const message = getErrorMessage(error, 'Failed to create game');
        return { error: message };
    }
}
