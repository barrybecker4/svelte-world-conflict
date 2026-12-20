import { playPath, OpenGamesManager as BaseOpenGamesManager, getDefaultPlayerName, getLobbySlotInfo } from 'shared-ui';
import { SPACE_WAR_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { loadPlayerName, saveGameCreator } from '#lib/client/stores/clientStorage.js';
import { goto } from '$app/navigation';
import { logger } from 'multiplayer-framework/shared';
import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
import {
    apiRowToSpaceWarLobbyGame,
    createSpaceWarLobbyMergeOptions,
    mergeFetchedSpaceWarGamesWithExisting,
    type SpaceWarLobbyGame
} from '#lib/client/lobby/lobbyState.js';

export type OpenGame = SpaceWarLobbyGame;

let errorClearTimeout: ReturnType<typeof setTimeout> | null = null;

function setTemporaryError(setError: (message: string | null) => void, message: string): void {
    if (errorClearTimeout !== null) {
        clearTimeout(errorClearTimeout);
    }
    setError(message);
    errorClearTimeout = setTimeout(() => {
        setError(null);
        errorClearTimeout = null;
    }, SPACE_WAR_CONSTANTS.ERROR_MESSAGE_TIMEOUT_MS);
}

export class OpenGamesManager extends BaseOpenGamesManager<OpenGame> {
    constructor() {
        super({
            fetchGames: async () => {
                const result = await GameApiClient.getOpenGames();
                return (result.games || []).map(row => apiRowToSpaceWarLobbyGame(row as Record<string, unknown>));
            },
            toDisplay: game => game,
            mergeFetchedWithExisting: mergeFetchedSpaceWarGamesWithExisting,
            mergeOptions: createSpaceWarLobbyMergeOptions(),
            getSlotInfo: (game, slotIndex) => {
                const slotInfo = getLobbySlotInfo(game as OpenGame, slotIndex);
                return {
                    type: slotInfo.type,
                    name: slotInfo.name,
                    canJoin: slotInfo.canJoin ?? false,
                    color: slotInfo.color
                };
            },
            async joinGame(gameId, { setError }) {
                try {
                    let playerName = loadPlayerName();
                    if (!playerName) {
                        playerName = getDefaultPlayerName(0);
                    }

                    logger.debug(`Attempting to join game ${gameId} as "${playerName}"`);

                    const result = (await GameApiClient.joinGame(gameId, playerName)) as {
                        success: boolean;
                        player?: { slotIndex: number; name: string };
                        gameStarted?: boolean;
                    };

                    if (!result.success || !result.player) {
                        throw new Error('Failed to join game');
                    }

                    saveGameCreator(gameId, {
                        playerId: result.player.slotIndex.toString(),
                        playerSlotIndex: result.player.slotIndex,
                        playerName: result.player.name,
                        isCreator: false
                    });

                    await goto(playPath(gameId));
                } catch (err) {
                    const errorMsg = err instanceof Error ? err.message : 'Network error joining game';
                    logger.error('Error joining game:', err);
                    setTemporaryError(setError, errorMsg);
                }
            }
        });
    }
}
