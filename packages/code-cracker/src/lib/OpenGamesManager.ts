import { OpenGamesManager as BaseOpenGamesManager, simpleHostSlotInfo } from 'shared-ui';
import { GameApiClient } from '#lib/GameApiClient.js';
import { createClientStorage } from 'multiplayer-framework/shared';
import { goto } from '$app/navigation';
import type { OpenGameInfo } from '#lib/game/types.js';
import { createMbLobbyMergeOptions, mergeFetchedOpenGamesWithExisting, toOpenGameDisplay } from '#lib/lobbyState.js';
import { MAX_PLAYERS } from '#lib/game/constants.js';

export interface OpenGameDisplay {
    gameId: string;
    status: string;
    creator: string;
    playerCount: number;
    maxPlayers: number;
    createdAt: number;
    players?: Array<{ slotIndex: number; name: string }>;
}

const storage = createClientStorage({ prefix: 'cc_' });

export class OpenGamesManager extends BaseOpenGamesManager<OpenGameDisplay, OpenGameInfo> {
    constructor() {
        super({
            fetchGames: () => GameApiClient.getOpenGames(),
            toDisplay: toOpenGameDisplay,
            mergeFetchedWithExisting: mergeFetchedOpenGamesWithExisting,
            mergeOptions: createMbLobbyMergeOptions(),
            getSlotInfo: (game, slotIndex) =>
                simpleHostSlotInfo(game, slotIndex, game.maxPlayers || MAX_PLAYERS),
            // Lobby joinMode="single" calls joinGame (not joinGameInSlot).
            async joinGame(gameId, { setError }) {
                const playerName = storage.loadPlayerName()?.trim();
                if (!playerName) {
                    setError('Enter your name first');
                    return;
                }
                setError(null);
                try {
                    const result = await GameApiClient.joinGame(gameId, playerName);
                    storage.saveGameCreator(gameId, {
                        playerId: String(result.player.slotIndex),
                        playerSlotIndex: result.player.slotIndex,
                        playerName: result.player.name
                    });
                    await goto(`/game/${gameId}`);
                } catch (e) {
                    setError(e instanceof Error ? e.message : 'Failed to join');
                }
            }
        });
    }
}
