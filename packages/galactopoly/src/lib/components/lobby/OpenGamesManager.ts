import { writable, type Writable } from 'svelte/store';
import { getDefaultPlayerName, getSlotInfoFromGame, type BaseSlotInfo } from '$lib/client/slots/slotUtils';
import { GALACTOPOLY_CONSTANTS } from '$lib/game/constants/gameConstants';
import { loadPlayerName, saveGameCreator } from '$lib/client/stores/clientStorage';
import { getPlayerConfig } from '$lib/game/constants/playerConfigs';
import { goto } from '$app/navigation';
import { logger } from 'multiplayer-framework/shared';
import { GameApiClient } from '$lib/client/gameController/GameApiClient';

// Re-export OpenGame type for consumers that import from this file
export type OpenGame = {
    gameId: string;
    creator: string;
    playerCount: number;
    maxPlayers: number;
    createdAt: number;
    gameType: string;
    pendingConfiguration?: any;
    players: Array<{ slotIndex: number; name: string }>;
};

export interface GameSlotInfo extends BaseSlotInfo {
    canJoin: boolean;
}

const LOBBY_POLL_INTERVAL_MS = 5000;
const ERROR_MESSAGE_TIMEOUT_MS = 5000;

export class OpenGamesManager {
    public games: Writable<OpenGame[]> = writable([]);
    public loading: Writable<boolean> = writable(true);
    public error: Writable<string | null> = writable(null);
    public wsConnected: Writable<boolean> = writable(false);

    private refreshInterval: number | null = null;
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
        this.startAutoRefresh();
    }

    async loadOpenGames() {
        // Don't load if we've been destroyed
        if (this.isDestroyed) {
            return 0;
        }

        try {
            // Only show loading indicator on initial load, not on subsequent polls
            if (!this.hasLoadedOnce) {
                this.loading.set(true);
            }
            this.error.set(null);

            logger.debug('Loading open games...');
            const games = await GameApiClient.getOpenGames();

            // Check again after async operation
            if (this.isDestroyed) {
                return 0;
            }

            logger.debug(`Received ${games.length} games:`, games);
            // Sort by duration (time since creation) in increasing order - most recently created first
            const now = Date.now();
            this.games.set(games.sort((a, b) => {
                const durationA = now - (a.createdAt || 0);
                const durationB = now - (b.createdAt || 0);
                return durationA - durationB;
            }));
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

    private async setupRealtimeUpdates() {
        if (typeof window === 'undefined') return;
        // TODO: Implement WebSocket connection for real-time lobby updates
        // For now, rely on polling in startAutoRefresh()
        this.wsConnected.set(false);
    }

    private startAutoRefresh() {
        // Auto-refresh every 5 seconds as backup
        this.refreshInterval = window.setInterval(() => {
            if (!this.isDestroyed) {
                this.loadOpenGames();
            }
        }, LOBBY_POLL_INTERVAL_MS);
        logger.debug(`Started polling interval: ${this.refreshInterval}`);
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
                    slotIndex: player.slotIndex,
                    isAI: player.isAI
                }
            });

            saveGameCreator(gameId, {
                playerId: player.slotIndex.toString(),
                playerSlotIndex: player.slotIndex,
                playerName: player.name
            });

            logger.debug(`Saved to localStorage - playerSlotIndex: ${player.slotIndex}, playerName: ${player.name}`);

            // Cleanup BEFORE navigation to ensure polling stops immediately
            logger.debug('Joining game - cleaning up lobby resources before navigation');
            this.destroy();

            await goto(`/game/${gameId}`);
        } catch (err: any) {
            const errorMsg = err instanceof Error ? err.message : 'Network error joining game';
            logger.error('Error joining game:', err);
            this.setTemporaryError(errorMsg);
        }
    }

    getSlotInfo(game: OpenGame, slotIndex: number): GameSlotInfo {
        const slotInfo = getSlotInfoFromGame(game, slotIndex, {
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

        if (this.refreshInterval !== null) {
            logger.debug(`Clearing polling interval: ${this.refreshInterval}`);
            window.clearInterval(this.refreshInterval);
            this.refreshInterval = null;
        }

        if (this.wsUnsubscribe) {
            this.wsUnsubscribe();
            this.wsUnsubscribe = null;
        }

        // Note: We do not disconnect the WebSocket here because it's a shared singleton
        // that may be used by other parts of the app (e.g., active game sessions).
        // We only clean up our local subscriptions and polling.

        this.wsConnected.set(false);
        logger.debug('OpenGamesManager: Cleanup complete');
    }
}
