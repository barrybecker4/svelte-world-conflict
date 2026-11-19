import { writable, type Writable } from 'svelte/store';
import { GAME_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { logger } from 'multiplayer-framework/shared';
import { getSlotInfoFromGame, type BaseSlotInfo } from 'shared-ui';
import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
import type { PendingGameData } from '#lib/game/entities/gameTypes.js';

export interface WaitingRoomSlotInfo extends BaseSlotInfo {
    color: string;
}

/**
 * Holds waiting-room game state plus start/leave actions. WebSocket connect/reconnect and
 * poll fallback are handled by `useWaitingRoomSync` in the component, which calls
 * `loadGameState` as its `fetchState`.
 */
export class WaitingRoomManager {
    public game: Writable<PendingGameData | null> = writable(null);
    public loading: Writable<boolean> = writable(true);
    public error: Writable<string | null> = writable(null);

    private gameId: string;
    private apiClient: GameApiClient;
    private currentPlayerId: number | null = null;

    constructor(gameId: string, currentPlayerId: number | null) {
        this.gameId = gameId;
        this.apiClient = new GameApiClient(gameId);
        this.currentPlayerId = currentPlayerId;
    }

    setCurrentPlayerId(playerId: number | null) {
        this.currentPlayerId = playerId;
    }

    /**
     * Sets an error message that automatically clears after timeout
     */
    private setTemporaryError(message: string) {
        this.error.set(message);
        setTimeout(() => this.error.set(null), GAME_CONSTANTS.ERROR_MESSAGE_TIMEOUT_MS);
    }

    setInitialGame(initialGame: PendingGameData | null) {
        if (initialGame) {
            this.game.set(initialGame);
            this.loading.set(false);
        }
    }

    /** Loads the latest game state. Returns true if the game has started (status === 'ACTIVE'). */
    async loadGameState(options: { showLoading?: boolean } = {}): Promise<boolean> {
        const showLoading = options.showLoading ?? true;
        try {
            if (showLoading) this.loading.set(true);
            const gameData = await this.apiClient.getGameState();

            this.game.set(gameData as PendingGameData);
            this.error.set(null);
            return gameData.status === 'ACTIVE';
        } catch (err) {
            logger.error('Error loading game state:', err);
            this.setTemporaryError('Network error loading game');
            return false;
        } finally {
            if (showLoading) this.loading.set(false);
        }
    }

    getSlotInfo(
        game: PendingGameData | null,
        slotIndex: number,
        getPlayerConfig: (index: number) => { colorStart: string }
    ): WaitingRoomSlotInfo {
        const slotInfo = getSlotInfoFromGame(game, slotIndex, {
            currentPlayerId: this.currentPlayerId,
            getPlayerColor: idx => getPlayerConfig(idx).colorStart
        });

        return slotInfo as WaitingRoomSlotInfo;
    }

    async startGame(onSuccess: () => void) {
        try {
            await this.apiClient.startGame();

            const { audioSystem } = await import('#lib/client/audio/AudioSystem.js');
            const { SOUNDS } = await import('#lib/client/audio/sounds.js');
            await audioSystem.playSound(SOUNDS.GAME_STARTED);

            onSuccess();
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : 'Network error starting game';
            this.setTemporaryError(errorMessage);
        }
    }

    async leaveGame(onSuccess: () => void) {
        try {
            const { removeGameCreator, loadGameCreator } = await import('#lib/client/stores/clientStorage.js');
            // Send our seat name so the server can refuse if this slot belongs to someone else.
            const creator = loadGameCreator(this.gameId);
            const playerName =
                creator && creator.playerSlotIndex === this.currentPlayerId ? creator.playerName : undefined;
            await this.apiClient.leaveGame(this.currentPlayerId?.toString() || '', playerName);

            removeGameCreator(this.gameId);
            onSuccess();
        } catch (err) {
            logger.error('Error leaving game:', err);
            const errorMessage = err instanceof Error ? err.message : 'Network error leaving game';
            this.setTemporaryError(errorMessage);
        }
    }
}
