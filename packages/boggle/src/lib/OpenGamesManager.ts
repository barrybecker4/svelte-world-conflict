import { OpenGamesManager as BaseOpenGamesManager, simpleHostSlotInfo } from 'shared-ui';
import { GameApiClient } from '$lib/GameApiClient';
import { createClientStorage } from 'multiplayer-framework/shared';
import { goto } from '$app/navigation';
import type { OpenGameInfo } from '$lib/game/types';
import {
    createBoggleLobbyMergeOptions,
    mergeFetchedOpenGamesWithExisting,
    toOpenGameDisplay
} from '$lib/lobbyState';

export interface OpenGameDisplay {
    gameId: string;
    status: string;
    creator: string;
    playerCount: number;
    maxPlayers: number;
    createdAt: number;
    roundDurationMinutes?: number;
    boardSize?: number;
    players?: Array<{ slotIndex: number; name: string }>;
}

const storage = createClientStorage({ prefix: 'boggle_' });

export class OpenGamesManager extends BaseOpenGamesManager<OpenGameDisplay, OpenGameInfo> {
    constructor() {
        super({
            fetchGames: () => GameApiClient.getOpenGames(),
            toDisplay: toOpenGameDisplay,
            mergeFetchedWithExisting: mergeFetchedOpenGamesWithExisting,
            mergeOptions: createBoggleLobbyMergeOptions(),
            getSlotInfo: (game, slotIndex) => simpleHostSlotInfo(game, slotIndex, game.maxPlayers),
            async joinGameInSlot(gameId, _slotIndex, { setError }) {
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
