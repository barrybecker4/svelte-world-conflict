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
import { getCompanyNameFromPayload } from '$lib/client/lobby/lobbyApiParsers';
import { saveGameCreator } from '$lib/client/stores/clientStorage';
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

export function mergeOptimisticIntoGames(
    currentGames: LobbyGame[],
    optimisticGame: LobbyGame
): LobbyGame[] {
    const alreadyHas = currentGames.some(game => game.gameId === optimisticGame.gameId);
    if (alreadyHas) {
        return currentGames;
    }
    return sortGamesByCreatedAt([optimisticGame, ...currentGames]);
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

async function saveCreatorAndGoto(
    gameId: string,
    creatorInfo: CreatorInfo,
    path: string
): Promise<void> {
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
        const creatorInfo: CreatorInfo = {
            playerId: result.playerId,
            playerSlotIndex: result.playerSlotIndex,
            playerName: displayName,
            isCreator: false
        };
        const path = `/game/${gameId}`;
        await saveCreatorAndGoto(gameId, creatorInfo, path);
        return { error: null };
    } catch (error) {
        logger.error('Failed to join game:', error);
        const message = getErrorMessage(error, 'Failed to join game');
        return { error: message };
    }
}

export async function submitCreateGame(
    payload: GameCreatedPayload,
    fallbackView: () => void
): Promise<{ error: string | null }> {
    try {
        const result = await createGame(payload);
        const companyName = getCompanyNameFromPayload(payload);
        const creatorInfo: CreatorInfo = {
            playerId: result.playerId,
            playerSlotIndex: result.playerSlotIndex,
            playerName: companyName,
            isCreator: true
        };
        const setupJson = JSON.stringify(payload.playerSetup);
        localStorage.setItem('its_player_setup', setupJson);
        const path = `/game/${result.gameId}`;
        await saveCreatorAndGoto(result.gameId, creatorInfo, path);
        return { error: null };
    } catch (error) {
        logger.error('Failed to create game:', error);
        fallbackView();
        const message = getErrorMessage(error, 'Failed to create game');
        return { error: message };
    }
}
