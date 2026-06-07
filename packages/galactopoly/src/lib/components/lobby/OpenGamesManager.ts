import { writable, type Writable } from 'svelte/store';
import { applyLobbyUpdateToStore, type LobbyGameRow } from 'shared-ui';
import { getDefaultPlayerName, getSlotInfoFromGame, type BaseSlotInfo } from '$lib/client/slots/slotUtils';
import { loadPlayerName, saveGameCreator } from '$lib/client/stores/clientStorage';
import { getPlayerConfig } from '$lib/game/constants/playerConfigs';
import { goto } from '$app/navigation';
import { logger, type LobbyUpdateMessage } from 'multiplayer-framework/shared';
import { GameApiClient } from '$lib/client/gameController/GameApiClient';
import {
    apiRowToOpenGame,
    createGalactopolyLobbyMergeOptions,
    mergeFetchedOpenGamesWithExisting
} from '$lib/client/lobby/lobbyState';

const lobbyMergeOptions = createGalactopolyLobbyMergeOptions();

// Re-export OpenGame type for consumers that import from this file
export type OpenGame = {
    gameId: string;
    status: string;
    creator: string;
    playerCount: number;
    maxPlayers: number;
    createdAt: number;
    gameType: string;
    pendingConfiguration?: any;
    players: Array<{ slotIndex: number; name: string; isAI?: boolean }>;
};

export interface GameSlotInfo extends BaseSlotInfo {
    canJoin: boolean;
}

const ERROR_MESSAGE_TIMEOUT_MS = 5000;

export class OpenGamesManager {
    public games: Writable<OpenGame[]> = writable([]);
    public loading: Writable<boolean> = writable(true);
    public error: Writable<string | null> = writable(null);
    public wsConnected: Writable<boolean> = writable(false);

    private wsUnsubscribe: (() => void) | null = null;
    private isDestroyed = false;
    private hasLoadedOnce = false;

    /**
     * Sets an error message that automatically clears after timeout
     */
    private setTemporaryError(message: string) {
        this.error.set(message);
        setTimeout(() => this.error.set(null), ERROR_MESSAGE_TIMEOUT_MS);
    }

    async initialize() {
        await this.loadOpenGames();
        await this.setupRealtimeUpdates();
    }

    async loadOpenGames() {
        // Don't load if we've been destroyed
        if (this.isDestroyed) {
            return 0;
        }

        try {
            // Only show loading indicator on initial load, not on subsequent updates
            if (!this.hasLoadedOnce) {
                this.loading.set(true);
            }
            this.error.set(null);

            logger.debug('Loading open games...');
            const rows = await GameApiClient.getOpenGames();
            const games = rows.map(apiRowToOpenGame);

            // Check again after async operation
            if (this.isDestroyed) {
                return 0;
            }

            logger.debug(`Received ${games.length} games:`, games);
            let current: OpenGame[] = [];
            const unsub = this.games.subscribe((v) => {
                current = v;
            });
            unsub();
            this.games.set(mergeFetchedOpenGamesWithExisting(current, games));
            this.hasLoadedOnce = true;
            return games.length;
        } catch (err) {
            if (this.isDestroyed) {
                return 0;
            }
            logger.error('Error loading games:', err);
            const errorMessage = err instanceof Error ? err.message : 'Failed to connect to server';
            this.error.set(errorMessage);
            return 0;
        } finally {
            if (!this.isDestroyed) {
                this.loading.set(false);
            }
        }
    }

    handleLobbyUpdate(message?: LobbyUpdateMessage): void {
        if (this.isDestroyed) return;
        applyLobbyUpdateToStore(this.games, message, lobbyMergeOptions, {
            setLoading: (loading) => this.loading.set(loading),
            onFallbackLoad: () => void this.loadOpenGames()
        });
    }

    private async setupRealtimeUpdates() {
        if (typeof window === 'undefined') return;
    }

    async joinGameInSlot(gameId: string, slotIndex: number) {
        try {
            // Load the player's saved name from localStorage
            let playerName = loadPlayerName();

            // Fallback to default slot name if no saved name
            if (!playerName) {
                try {
                    playerName = getPlayerConfig(slotIndex).defaultName;
                } catch (error) {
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

            logger.debug(`Saved to localStorage - playerSlotIndex: ${player.slotIndex}, playerName: ${player.name}`);

            // Cleanup BEFORE navigation
            logger.debug('Joining game - cleaning up lobby resources before navigation');
            this.destroy();

            await goto(`/game/${gameId}`);
        } catch (err: any) {
            const errorMsg = err instanceof Error ? err.message : 'Network error joining game';
            logger.error('Error joining game:', err);
            this.setTemporaryError(errorMsg);
        }
    }

    getSlotInfo(game: LobbyGameRow, slotIndex: number): GameSlotInfo {
        const slotInfo = getSlotInfoFromGame(game as OpenGame, slotIndex, {
            maxPlayers: game.maxPlayers
        });

        return {
            type: slotInfo.type,
            name: slotInfo.name,
            canJoin: slotInfo.canJoin ?? false
        };
    }

    destroy() {
        if (this.isDestroyed) {
            logger.debug('OpenGamesManager: Already destroyed, skipping cleanup');
            return;
        }

        logger.debug('OpenGamesManager: Cleaning up...');
        this.isDestroyed = true;

        if (this.wsUnsubscribe) {
            this.wsUnsubscribe();
            this.wsUnsubscribe = null;
        }

        // Note: We do not disconnect the WebSocket here because it's managed by
        // the useLobbyWebSocket composable in +page.svelte, which handles cleanup.
        // We only clean up our local subscriptions.

        this.wsConnected.set(false);
        logger.debug('OpenGamesManager: Cleanup complete');
    }
}
