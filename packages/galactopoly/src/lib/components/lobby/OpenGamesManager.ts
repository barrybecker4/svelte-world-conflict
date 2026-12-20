import { playPath, OpenGamesManager as BaseOpenGamesManager, getDefaultPlayerName, getSlotInfoFromGame } from 'shared-ui';
import { loadPlayerName, saveGameCreator } from '#lib/client/stores/clientStorage.js';
import { stashOpeningPresentation } from '#lib/client/stores/pendingOpeningPresentation.js';
import { getPlayerConfig } from '#lib/game/constants/playerConfigs.js';
import { goto } from '$app/navigation';
import { logger } from 'multiplayer-framework/shared';
import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
import {
    apiRowToOpenGame,
    createGalactopolyLobbyMergeOptions,
    mergeFetchedOpenGamesWithExisting
} from '#lib/client/lobby/lobbyState.js';

// Re-export OpenGame type for consumers that import from this file
export type OpenGame = {
    gameId: string;
    roomCode?: string;
    status: string;
    creator: string;
    playerCount: number;
    maxPlayers: number;
    createdAt: number;
    gameType: string;
    pendingConfiguration?: any;
    players: Array<{ slotIndex: number; name: string; isAI?: boolean }>;
};

const ERROR_MESSAGE_TIMEOUT_MS = 5000;

function setTemporaryError(setError: (message: string | null) => void, message: string): void {
    setError(message);
    setTimeout(() => setError(null), ERROR_MESSAGE_TIMEOUT_MS);
}

export class OpenGamesManager extends BaseOpenGamesManager<OpenGame> {
    constructor() {
        super({
            fetchGames: async () => (await GameApiClient.getOpenGames()).map(apiRowToOpenGame),
            toDisplay: game => game,
            mergeFetchedWithExisting: mergeFetchedOpenGamesWithExisting,
            mergeOptions: createGalactopolyLobbyMergeOptions(),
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

                    logger.debug(`Join response received:`, {
                        requestedSlot: slotIndex,
                        returnedPlayer: {
                            name: player.name,
                            slotIndex: player.slotIndex
                        }
                    });

                    saveGameCreator(gameId, {
                        playerId: player.slotIndex.toString(),
                        playerSlotIndex: player.slotIndex,
                        playerName: player.name
                    });
                    stashOpeningPresentation(gameId, result.presentation);

                    logger.debug(
                        `Saved to localStorage - playerSlotIndex: ${player.slotIndex}, playerName: ${player.name}`
                    );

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
