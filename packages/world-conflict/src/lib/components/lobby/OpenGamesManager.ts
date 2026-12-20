import { playPath, OpenGamesManager as BaseOpenGamesManager, getDefaultPlayerName, getSlotInfoFromGame } from 'shared-ui';
import { GAME_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { loadPlayerName, saveGameCreator } from '#lib/client/stores/clientStorage.js';
import { getPlayerConfig } from '#lib/game/constants/playerConfigs.js';
import { goto } from '$app/navigation';
import { logger } from 'multiplayer-framework/shared';
import { GameApiClient, type OpenGame } from '#lib/client/gameController/GameApiClient.js';
import { createWorldConflictLobbyMergeOptions, mergeFetchedOpenGamesWithExisting } from '#lib/client/lobby/lobbyState.js';

function setTemporaryError(setError: (message: string | null) => void, message: string): void {
    setError(message);
    setTimeout(() => setError(null), GAME_CONSTANTS.ERROR_MESSAGE_TIMEOUT_MS);
}

// Re-export OpenGame type for consumers that import from this file
export type { OpenGame };

export class OpenGamesManager extends BaseOpenGamesManager<OpenGame> {
    constructor() {
        super({
            fetchGames: () => GameApiClient.listOpenGames(),
            toDisplay: game => game,
            mergeFetchedWithExisting: mergeFetchedOpenGamesWithExisting,
            mergeOptions: createWorldConflictLobbyMergeOptions(),
            getSlotInfo: (game, slotIndex) => {
                const slotInfo = getSlotInfoFromGame(game as OpenGame, slotIndex, {
                    maxPlayers: game.maxPlayers
                });
                return {
                    type: slotInfo.type,
                    name: slotInfo.name,
                    canJoin: slotInfo.canJoin ?? false
                };
            },
            async joinGameInSlot(gameId, slotIndex, { setError }) {
                try {
                    let playerName = loadPlayerName();
                    if (!playerName) {
                        try {
                            playerName = getPlayerConfig(slotIndex).defaultName;
                        } catch {
                            playerName = getDefaultPlayerName(slotIndex);
                        }
                    }

                    logger.debug(`Attempting to join game ${gameId} in slot ${slotIndex} as "${playerName}"`);

                    const apiClient = new GameApiClient(gameId);
                    const result = await apiClient.joinGame(playerName, slotIndex);
                    const player = result.player;

                    saveGameCreator(gameId, {
                        playerId: player.slotIndex.toString(),
                        playerSlotIndex: player.slotIndex,
                        playerName: player.name,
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
