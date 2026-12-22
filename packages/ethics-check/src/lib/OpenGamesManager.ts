import { playPath, OpenGamesManager as BaseOpenGamesManager, simpleHostSlotInfo } from 'shared-ui';
import { GameApiClient } from '#lib/GameApiClient.js';
import { createClientStorage } from 'multiplayer-framework/shared';
import { goto } from '$app/navigation';
import type { OpenGameInfo } from '#lib/game/types.js';
import { createEthicsCheckLobbyMergeOptions, mergeFetchedOpenGamesWithExisting, toOpenGameDisplay } from '#lib/lobbyState.js';

export interface OpenGameDisplay {
    gameId: string;
    roomCode?: string;
    status: string;
    hostSlotIndex?: number;
    creator: string;
    playerCount: number;
    maxPlayers: number;
    createdAt: number;
    players?: Array<{ slotIndex: number; name: string }>;
}

const storage = createClientStorage({ prefix: 'echeck_' });

export class OpenGamesManager extends BaseOpenGamesManager<OpenGameDisplay, OpenGameInfo> {
    constructor() {
        super({
            fetchGames: () => GameApiClient.getOpenGames(),
            toDisplay: toOpenGameDisplay,
            mergeFetchedWithExisting: mergeFetchedOpenGamesWithExisting,
            mergeOptions: createEthicsCheckLobbyMergeOptions(),
            getSlotInfo: (game, slotIndex) => simpleHostSlotInfo(game, slotIndex, game.maxPlayers ?? 4),
            // Lobby joinMode="single" calls joinGame (first open seat); joinGameInSlot is unused.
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
