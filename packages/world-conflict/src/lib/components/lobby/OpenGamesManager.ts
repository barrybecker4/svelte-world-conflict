import { writable, type Writable } from 'svelte/store';
import {
    applyLobbyUpdateToStore,
    getDefaultPlayerName,
    getSlotInfoFromGame,
    type BaseSlotInfo,
    type LobbyGameRow
} from 'shared-ui';
import { GAME_CONSTANTS } from '$lib/game/constants/gameConstants';
import { loadPlayerName, saveGameCreator } from '$lib/client/stores/clientStorage';
import { getPlayerConfig } from '$lib/game/constants/playerConfigs';
import { goto } from '$app/navigation';
import { logger, type LobbyUpdateMessage } from 'multiplayer-framework/shared';
import { GameApiClient, type OpenGame } from '$lib/client/gameController/GameApiClient';
import {
    createWorldConflictLobbyMergeOptions,
    mergeFetchedOpenGamesWithExisting
} from '$lib/client/lobby/lobbyState';

const lobbyMergeOptions = createWorldConflictLobbyMergeOptions();

// Re-export OpenGame type for consumers that import from this file
export type { OpenGame };

export interface GameSlotInfo extends BaseSlotInfo {
    canJoin: boolean;
}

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
        setTimeout(() => this.error.set(null), GAME_CONSTANTS.ERROR_MESSAGE_TIMEOUT_MS);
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

            const games = await GameApiClient.listOpenGames();

            if (this.isDestroyed) {
                return 0;
            }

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
        this.wsConnected.set(false);
    }

    private startAutoRefresh() {
        // Auto-refresh every 10 seconds as backup
        this.refreshInterval = window.setInterval(() => {
            if (!this.isDestroyed) {
                this.loadOpenGames();
            }
        }, GAME_CONSTANTS.LOBBY_POLL_INTERVAL_MS);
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

            saveGameCreator(gameId, {
                playerId: player.slotIndex.toString(),
                playerSlotIndex: player.slotIndex,
                playerName: player.name,
                isCreator: false
            });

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
            return;
        }

        this.isDestroyed = true;

        if (this.refreshInterval !== null) {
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
    }
}
