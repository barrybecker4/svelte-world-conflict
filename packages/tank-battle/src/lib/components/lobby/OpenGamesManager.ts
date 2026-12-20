import { playPath, OpenGamesManager as BaseOpenGamesManager, getDefaultPlayerName, getLobbySlotInfo } from 'shared-ui';
import { TANK_BATTLE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { loadPlayerName, saveGameCreator } from '#lib/client/stores/clientStorage.js';
import { goto } from '$app/navigation';
import { logger } from 'multiplayer-framework/shared';
import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
import {
    apiRowToTankLobbyGame,
    createTankLobbyMergeOptions,
    mergeFetchedTankGamesWithExisting,
    type TankLobbyGame
} from '#lib/client/lobby/lobbyState.js';

export type OpenGame = TankLobbyGame;

let errorClearTimeout: ReturnType<typeof setTimeout> | null = null;

function setTemporaryError(setError: (message: string | null) => void, message: string): void {
    if (errorClearTimeout !== null) {
        clearTimeout(errorClearTimeout);
    }
    setError(message);
    errorClearTimeout = setTimeout(() => {
        setError(null);
        errorClearTimeout = null;
    }, TANK_BATTLE_CONSTANTS.ERROR_MESSAGE_TIMEOUT_MS);
}

/** Join errors that mean the open-list row is stale and should be dropped immediately. */
export function shouldDropLobbyGameOnJoinError(message: string): boolean {
    const lower = message.toLowerCase();
    return (
        lower.includes('not accepting new players') ||
        lower.includes('game not found') ||
        lower.includes('game is full')
    );
}

export class OpenGamesManager extends BaseOpenGamesManager<OpenGame> {
    constructor() {
        let manager!: OpenGamesManager;

        super({
            fetchGames: async () => {
                const result = await GameApiClient.getOpenGames();
                return (result.games || []).map(row => apiRowToTankLobbyGame(row as Record<string, unknown>));
            },
            toDisplay: game => game,
            mergeFetchedWithExisting: mergeFetchedTankGamesWithExisting,
            mergeOptions: createTankLobbyMergeOptions(),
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

                    if (shouldDropLobbyGameOnJoinError(errorMsg)) {
                        manager.games.update(games => games.filter(g => g.gameId !== gameId));
                        void manager.loadOpenGames();
                    }
                }
            }
        });

        manager = this;
    }
}
