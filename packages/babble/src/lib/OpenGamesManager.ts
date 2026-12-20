import { playPath, OpenGamesManager as BaseOpenGamesManager, simpleHostSlotInfo } from 'shared-ui';
import { GameApiClient } from '#lib/GameApiClient.js';
import { createClientStorage } from 'multiplayer-framework/shared';
import { goto } from '$app/navigation';
import { joinBabbleGame } from '#lib/client/playerSession.js';
import type { OpenGameInfo } from '#lib/game/types.js';
import { createBabbleLobbyMergeOptions, mergeFetchedOpenGamesWithExisting, toOpenGameDisplay } from '#lib/lobbyState.js';

export interface OpenGameDisplay {
    gameId: string;
    roomCode?: string;
    status: string;
    hostSlotIndex?: number;
    creator: string;
    playerCount: number;
    maxPlayers: number;
    createdAt: number;
    playMode?: string;
    hintsEnabled?: boolean;
    turnSeconds?: number | null;
    players?: Array<{ slotIndex: number; name: string }>;
}

const storage = createClientStorage({ prefix: 'babble_' });

export class OpenGamesManager extends BaseOpenGamesManager<OpenGameDisplay, OpenGameInfo> {
    constructor() {
        super({
            fetchGames: () => GameApiClient.getOpenGames(),
            toDisplay: toOpenGameDisplay,
            mergeFetchedWithExisting: mergeFetchedOpenGamesWithExisting,
            mergeOptions: createBabbleLobbyMergeOptions(),
            getSlotInfo: (game, slotIndex) => simpleHostSlotInfo(game, slotIndex, game.maxPlayers),
            async joinGame(gameId, { setError }) {
                const playerName = storage.loadPlayerName()?.trim();
                if (!playerName) {
                    setError('Enter your name first');
                    return;
                }
                setError(null);
                try {
                    await joinBabbleGame(storage, gameId, playerName);
                    await goto(playPath(gameId));
                } catch (e) {
                    setError(e instanceof Error ? e.message : 'Failed to join');
                }
            }
        });
    }
}
