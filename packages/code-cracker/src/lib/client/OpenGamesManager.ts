import { playPath, OpenGamesManager as BaseOpenGamesManager, simpleHostSlotInfo } from 'shared-ui';
import { GameApiClient } from '#lib/client/GameApiClient.js';
import { createClientStorage } from 'multiplayer-framework/shared';
import { goto } from '$app/navigation';
import type { OpenGameInfo } from '#lib/game/types.js';
import {
    createMbLobbyMergeOptions,
    mergeFetchedOpenGamesWithExisting,
    toOpenGameDisplay,
    type OpenGameDisplay
} from '#lib/lobby/lobbyState.js';
import { MAX_PLAYERS } from '#lib/game/constants.js';

export type { OpenGameDisplay };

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
            // Lobby joinMode="slots" opens the waiting room; this path is unused unless joinMode is single.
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
                    await goto(playPath(gameId));
                } catch (e) {
                    setError(e instanceof Error ? e.message : 'Failed to join');
                }
            }
        });
    }
}
