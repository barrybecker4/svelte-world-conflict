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
} from '#lib/client/lobby/lobbyApi.js';
import {
    defaultIsPendingLobby,
    defaultPreserveLobbySummaryFields,
    isGameCreatedMessage,
    mergeFetchedWithExisting,
    type LobbyGameSummary,
    type LobbyMergeOptions
} from 'multiplayer-framework/shared';
import { getCompanyNameFromPayload } from '#lib/client/lobby/lobbyApiParsers.js';
import { saveGameCreator, savePlayerSetupDraft } from '#lib/client/stores/clientStorage.js';
import { initializeGameState } from '#lib/stores/gameState.js';
import type { GameStateData, PlayerSetup } from '#lib/game/types.js';
import { logger } from 'multiplayer-framework/shared';

export type { LobbyGame, GameCreatedPayload };
export { isGameCreatedMessage };

export function createItsLobbyMergeOptions(): LobbyMergeOptions<LobbyGame> {
    return {
        isStillInLobby: defaultIsPendingLobby,
        sortGames: sortGamesByCreatedAt,
        summaryToGame: summary => summary as LobbyGame,
        shouldKeepFetchedExtra: game => game.status === 'PENDING',
        preserveOnUpdate: (prev, updated) =>
            defaultPreserveLobbySummaryFields(
                prev as LobbyGame & LobbyGameSummary,
                updated as LobbyGame & LobbyGameSummary
            ) as LobbyGame
    };
}

/**
 * Merge GET /api/game/list results with games already on the client (e.g. from WebSocket).
 * The list endpoint can lag KV briefly; without this, a fetch can overwrite a live lobby row.
 */
export function mergeFetchedLobbyGamesWithExisting(current: LobbyGame[], fetched: LobbyGame[]): LobbyGame[] {
    return mergeFetchedWithExisting(current, fetched, createItsLobbyMergeOptions());
}

export async function fetchGamesForLobby(optimisticGame?: LobbyGame): Promise<{
    games: LobbyGame[];
    error: string | null;
}> {
    const result = await fetchGamesList(optimisticGame);
    return { games: result.games, error: result.error };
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
    playerName: string,
    playerSetup: PlayerSetup,
    slotIndex?: number
): Promise<{ error: string | null }> {
    try {
        const result = await joinGame(gameId, playerName, playerSetup, slotIndex);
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
        saveGameCreator(result.gameId, creatorInfo);
        if (result.status === 'ACTIVE' && result.gameState) {
            initializeGameState(result.gameState as GameStateData, result.playerId, result.gameId);
        }
        await goto(`/game/${result.gameId}`);
        return { error: null };
    } catch (error) {
        logger.error('Failed to create game:', error);
        const message = getErrorMessage(error, 'Failed to create game');
        return { error: message };
    }
}
