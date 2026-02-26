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
import { saveGameCreator, savePlayerName } from '$lib/client/stores/clientStorage';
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

export async function submitJoinGame(
    gameId: string,
    slotIndex: number,
    playerName: string,
    playerSetup: PlayerSetup
): Promise<{ error: string | null }> {
    try {
        const result = await joinGame(gameId, slotIndex, playerName, playerSetup);
        const displayName = playerName || 'Player';
        saveGameCreator(gameId, {
            playerId: result.playerId,
            playerSlotIndex: result.playerSlotIndex,
            playerName: displayName,
            isCreator: false
        });
        const path = `/game/${gameId}`;
        await goto(path);
        return { error: null };
    } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to join game';
        logger.error('Failed to join game:', error);
        return { error: message };
    }
}

export function getCreatorCompanyNameFromPayload(payload: GameCreatedPayload): string {
    const setup = payload?.playerSetup;
    if (!setup?.companyName) {
        return 'Player';
    }
    const trimmed = String(setup.companyName).trim();
    return trimmed || 'Player';
}

export async function submitCreateGame(
    payload: GameCreatedPayload,
    fallbackView: () => void
): Promise<{ error: string | null }> {
    try {
        const result = await createGame(payload);
        const companyName = getCreatorCompanyNameFromPayload(payload);
        saveGameCreator(result.gameId, {
            playerId: result.playerId,
            playerSlotIndex: result.playerSlotIndex,
            playerName: companyName,
            isCreator: true
        });
        const setupJson = JSON.stringify(payload.playerSetup);
        localStorage.setItem('its_player_setup', setupJson);
        const path = `/game/${result.gameId}`;
        await goto(path);
        return { error: null };
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        logger.error('Failed to create game:', error);
        fallbackView();
        return { error: message };
    }
}
