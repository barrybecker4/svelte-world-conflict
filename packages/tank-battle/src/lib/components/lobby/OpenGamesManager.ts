import { get, writable, type Writable } from 'svelte/store';
import {
    applyLobbyUpdateToStore,
    getDefaultPlayerName,
    getSlotInfoFromGame,
    type BaseSlotInfo,
    type LobbyGameRow
} from 'shared-ui';
import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
import { loadPlayerName, saveGameCreator } from '$lib/client/stores/clientStorage';
import { getPlayerDefaultName } from '$lib/game/constants/playerConfigs';
import { goto } from '$app/navigation';
import { logger, type LobbyUpdateMessage } from 'multiplayer-framework/shared';
import { GameApiClient } from '$lib/client/gameController/GameApiClient';
import {
    apiRowToTankLobbyGame,
    createTankLobbyMergeOptions,
    mergeFetchedTankGamesWithExisting,
    type TankLobbyGame
} from '$lib/client/lobby/lobbyState';

const lobbyMergeOptions = createTankLobbyMergeOptions();

export type OpenGame = TankLobbyGame;

export interface GameSlotInfo extends BaseSlotInfo {
    canJoin: boolean;
    color?: string;
}

export class OpenGamesManager {
    public games: Writable<OpenGame[]> = writable([]);
    public loading: Writable<boolean> = writable(true);
    public error: Writable<string | null> = writable(null);
    public wsConnected: Writable<boolean> = writable(false);

    private refreshInterval: number | null = null;
    private errorClearTimeout: ReturnType<typeof setTimeout> | null = null;
    private isDestroyed = false;
    private hasLoadedOnce = false;

    private setTemporaryError(message: string) {
        if (this.errorClearTimeout !== null) {
            clearTimeout(this.errorClearTimeout);
        }
        this.error.set(message);
        this.errorClearTimeout = setTimeout(() => {
            this.error.set(null);
            this.errorClearTimeout = null;
        }, TANK_BATTLE_CONSTANTS.ERROR_MESSAGE_TIMEOUT_MS);
    }

    async initialize() {
        await this.loadOpenGames();
        this.startAutoRefresh();
    }

    async loadOpenGames() {
        if (this.isDestroyed) {
            return 0;
        }

        try {
            if (!this.hasLoadedOnce) {
                this.loading.set(true);
            }
            this.error.set(null);

            const result = await GameApiClient.getOpenGames();
            const games = (result.games || []).map(row => apiRowToTankLobbyGame(row as Record<string, unknown>));

            if (this.isDestroyed) {
                return 0;
            }

            const current = get(this.games);
            this.games.set(mergeFetchedTankGamesWithExisting(current, games));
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
            setLoading: loading => this.loading.set(loading),
            onFallbackLoad: () => void this.loadOpenGames()
        });
    }

    private startAutoRefresh() {
        this.refreshInterval = window.setInterval(() => {
            if (!this.isDestroyed) {
                this.loadOpenGames();
            }
        }, TANK_BATTLE_CONSTANTS.LOBBY_POLL_INTERVAL_MS);
    }

    async joinGameInSlot(gameId: string, slotIndex: number) {
        try {
            let playerName = loadPlayerName();
            if (!playerName) {
                playerName = getPlayerDefaultName(slotIndex) || getDefaultPlayerName(slotIndex);
            }

            logger.debug(`Attempting to join game ${gameId} in slot ${slotIndex} as "${playerName}"`);

            const result = (await GameApiClient.joinGame(gameId, playerName, slotIndex)) as {
                success: boolean;
                player?: { slotIndex: number; name: string };
            };

            if (!result.success || !result.player) {
                throw new Error('Failed to join game');
            }

            saveGameCreator(gameId, {
                playerId: result.player.slotIndex.toString(),
                playerSlotIndex: result.player.slotIndex,
                playerName: result.player.name,
                isCreator: false
            });

            this.destroy();
            await goto(`/game/${gameId}`);
        } catch (err) {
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
            canJoin: slotInfo.canJoin ?? false,
            color: slotInfo.color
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

        if (this.errorClearTimeout !== null) {
            clearTimeout(this.errorClearTimeout);
            this.errorClearTimeout = null;
        }

        this.wsConnected.set(false);
    }
}
