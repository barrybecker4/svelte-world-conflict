import { playPath, OpenGamesManager as BaseOpenGamesManager, hostSlotAwareSlotInfo } from 'shared-ui';
import { GameApiClient } from '#lib/GameApiClient.js';
import type { OpenGameInfo, Player } from '#lib/game/types.js';
import { createClientStorage } from 'multiplayer-framework/shared';
import { goto } from '$app/navigation';
import {
    createQuantumTttLobbyMergeOptions,
    mergeFetchedOpenGamesWithExisting,
    toOpenGameDisplay
} from '#lib/lobbyState.js';

export interface OpenGameDisplay {
    gameId: string;
    roomCode?: string;
    status: string;
    creator: string;
    playerCount: number;
    maxPlayers: number;
    createdAt: number;
    players?: Player[];
    hostSlotIndex?: 0 | 1;
}

const storage = createClientStorage({ prefix: 'qttt_' });

export class OpenGamesManager extends BaseOpenGamesManager<OpenGameDisplay, OpenGameInfo> {
    constructor() {
        super({
            fetchGames: () => GameApiClient.getOpenGames(),
            toDisplay: toOpenGameDisplay,
            mergeFetchedWithExisting: mergeFetchedOpenGamesWithExisting,
            mergeOptions: createQuantumTttLobbyMergeOptions(),
            getSlotInfo: (game, slotIndex) => hostSlotAwareSlotInfo(game as OpenGameDisplay, slotIndex),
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
                    await goto(playPath(gameId));
                } catch (e) {
                    setError(e instanceof Error ? e.message : 'Failed to join');
                }
            }
        });
    }
}
