/**
 * Game storage service for Into the Singularity
 * Handles persistence of game state with hybrid approach:
 * - PENDING games: KV storage (eventual consistency OK for lobby)
 * - ACTIVE/COMPLETED games: DO storage (strongly consistent for gameplay)
 */

import { KVStorageAdapter } from 'multiplayer-framework/server';
import type { GameRecord, PlayerRecord, GameState, GameStateData } from '$lib/game/types';
import { logger } from 'multiplayer-framework/shared';
import { isConnectionError } from '../networkUtils';
import { deserializeGameState } from '$lib/game/state/gameStateDeserializer';
import { serializeGameState } from '$lib/game/state/gameStateSerializer';
import { WebSocketWorkerGameRecordStore } from './WebSocketWorkerGameRecordStore';
import { GameStatsService } from './GameStatsService';

interface StoredGameRecord extends Omit<GameRecord, 'gameState' | 'playerSetups'> {
    gameState?: GameState | GameStateData | null;
    playerSetups?: Record<number, unknown> | Map<number, unknown>;
}

export class VersionConflictError extends Error {
    constructor(
        public gameId: string,
        public expectedLastUpdateAt: number,
        public actualLastUpdateAt: number,
        message: string
    ) {
        super(message);
        this.name = 'VersionConflictError';
    }
}

export class GameStorage {
    private storage: KVStorageAdapter;
    private platform: App.Platform | null = null;
    private remoteStore: WebSocketWorkerGameRecordStore;

    constructor(storage: KVStorageAdapter, platform?: App.Platform) {
        this.storage = storage;
        this.platform = platform || null;
        this.remoteStore = new WebSocketWorkerGameRecordStore();
    }

    /**
     * Create a game storage instance with platform auto-configuration
     */
    static create(platform: App.Platform): GameStorage {
        const kv = platform?.env?.INTO_THE_SINGULARITY_KV;
        if (!kv) {
            throw new Error('INTO_THE_SINGULARITY_KV binding not found');
        }
        const storageAdapter = new KVStorageAdapter(kv, 'INTO_THE_SINGULARITY_KV');
        return new GameStorage(storageAdapter, platform);
    }

    private getStatsService(): GameStatsService | null {
        if (!this.platform) return null;
        return GameStatsService.create(this.platform);
    }

    /**
     * Load only lastUpdateAt (GET /state?meta=1).
     * Avoids loading full game record; use when only version/timestamp is needed.
     */
    async getGameMeta(gameId: string): Promise<{ lastUpdateAt: number } | null> {
        try {
            return await this.remoteStore.loadGameMeta(gameId);
        } catch {
            return null;
        }
    }

    /**
     * Get a game by ID
     *
     * Storage strategy:
     * - Try DO first (for ACTIVE/COMPLETED games)
     * - If DO returns null, try KV (for PENDING games)
     */
    async getGame(gameId: string): Promise<GameRecord | null> {
        // Try DO first (for ACTIVE/COMPLETED games)
        try {
            const remote = await this.remoteStore.loadGame(gameId);
            if (remote) {
                // Always deserialize game state (safe to call on already-deserialized data)
                // deserializeGameState checks if it's already deserialized and returns early
                if (remote.gameState) {
                    remote.gameState = deserializeGameState(remote.gameState as GameStateData | GameState);
                }
                return remote;
            }
        } catch (error) {
            // WebSocketWorkerGameRecordStore now handles fetch errors internally,
            // but catch any unexpected errors here
            if (!isConnectionError(error)) {
                logger.warn(`[GameStorage] Unexpected error loading from DO for ${gameId}, falling back to KV:`, error);
            }
            // Fall through to KV fallback
        }

        // DO returned null - try KV (for PENDING games)
        const game = await this.storage.get<StoredGameRecord>(`its_game:${gameId}`);
        if (!game) {
            return null;
        }

        // Deserialize game state if it exists
        if (game.gameState) {
            game.gameState = deserializeGameState(game.gameState);
        }

        // Deserialize playerSetups object back to Map
        if (game.playerSetups && typeof game.playerSetups === 'object' && !(game.playerSetups instanceof Map)) {
            game.playerSetups = new Map(Object.entries(game.playerSetups).map(([k, v]) => [Number(k), v]));
        }

        return game as GameRecord;
    }

    /**
     * Save a game with optimistic locking
     *
     * Storage strategy:
     * - PENDING games: Stored in KV only (eventual consistency OK for lobby)
     * - ACTIVE/COMPLETED games: Stored in DO only (strongly consistent)
     *
     * @param expectedLastUpdateAt Optional timestamp for optimistic locking (prevents lost updates)
     */
    async saveGame(game: GameRecord, expectedLastUpdateAt?: number): Promise<void> {
        // Only load the existing record when we need to detect a COMPLETED transition (for stats).
        // Avoid loading the full game state on every tick save — it is large and creates heap pressure.
        let previousStatus: string | undefined;
        if (game.status === 'COMPLETED') {
            const existingGame = await this.getGame(game.gameId);
            previousStatus = existingGame?.status;
        }

        // PENDING games: write to KV only
        if (game.status === 'PENDING') {
            const recordToSave: StoredGameRecord = {
                ...game,
                lastUpdateAt: game.lastUpdateAt || Date.now(),
                // KV storage requires JSON-serializable data (Maps/Dates must be serialized)
                gameState: game.gameState ? serializeGameState(game.gameState) : null,
                // Serialize playerSetups Map to object
                playerSetups: game.playerSetups ? Object.fromEntries(game.playerSetups) : undefined
            };
            await this.storage.put<StoredGameRecord>(`its_game:${game.gameId}`, recordToSave);
            return;
        }

        // ACTIVE/COMPLETED games: write to DO only (strongly consistent)
        try {
            // Ensure game state is serialized before sending to DO (GameStateData is JSON-serializable)
            const serializedState = game.gameState ? serializeGameState(game.gameState) : null;
            const gameToSave = {
                ...game,
                gameState: serializedState,
                lastUpdateAt: game.lastUpdateAt || Date.now()
            };

            const saved = await this.remoteStore.saveGame(game.gameId, gameToSave as GameRecord, expectedLastUpdateAt);
            game.lastUpdateAt = saved.lastUpdateAt;

            // Best-effort cleanup: remove any stale PENDING KV record so started games
            // don't keep showing up in the lobby list (which reads KV).
            try {
                await this.storage.delete(`its_game:${game.gameId}`);
            } catch (error) {
                logger.warn(`[GameStorage] Failed to delete stale KV record for ${game.gameId}:`, error);
            }

            // Record stats on status transition (best-effort)
            if (previousStatus !== 'COMPLETED' && game.status === 'COMPLETED') {
                const statsService = this.getStatsService();
                await statsService?.recordGameCompleted(game);
            }
        } catch (error) {
            // Check for version conflicts first - these should be handled properly even in local dev
            // Version conflicts indicate real concurrency issues that should be retried, not silently
            // fall back to KV (which loses optimistic locking protection).
            if (error instanceof Error && (error as any).name === 'RemoteVersionConflict') {
                throw new VersionConflictError(
                    game.gameId,
                    (error as any).expectedLastUpdateAt ?? expectedLastUpdateAt ?? 0,
                    (error as any).actualLastUpdateAt ?? 0,
                    'Game was modified by another request. Please retry.'
                );
            }

            // Local dev fallback: if the WebSocket worker/DO isn't running, keep ACTIVE games in KV
            // so gameplay can still function via polling/ticks.
            // This should only happen for connection/timeout errors, not version conflicts.
            const maybeProcess = (globalThis as any).process as any;
            const isNode = !!maybeProcess?.versions?.node;
            const isLocalNodeDev = isNode && (import.meta.env.DEV ?? false);

            if (isLocalNodeDev) {
                // Only log at debug level for expected connection errors (worker not running)
                if (isConnectionError(error)) {
                    logger.debug(
                        `[GameStorage] DO not available for ${game.gameId} in local dev, using KV fallback. ` +
                            `Start the websocket worker (npm run dev:websocket) for strongly-consistent storage.`
                    );
                } else {
                    // Log unexpected errors at warn level
                    logger.warn(
                        `[GameStorage] DO save failed for ${game.gameId} in local dev, falling back to KV.`,
                        error
                    );
                }

                const recordToSave: StoredGameRecord = {
                    ...game,
                    lastUpdateAt: game.lastUpdateAt || Date.now(),
                    gameState: game.gameState ? serializeGameState(game.gameState) : null,
                    playerSetups: game.playerSetups ? Object.fromEntries(game.playerSetups) : undefined
                };

                await this.storage.put<StoredGameRecord>(`its_game:${game.gameId}`, recordToSave);

                // Record stats on status transition (best-effort)
                if (previousStatus !== 'COMPLETED' && game.status === 'COMPLETED') {
                    const statsService = this.getStatsService();
                    await statsService?.recordGameCompleted(game);
                }

                return;
            }

            // Fail fast - no fallbacks
            throw error;
        }
    }

    /**
     * Delete a game
     *
     * Deletes from both KV (for PENDING games) and DO (for ACTIVE/COMPLETED games)
     */
    async deleteGame(gameId: string): Promise<void> {
        // Record as abandoned if game was not completed (best-effort)
        try {
            const game = await this.getGame(gameId);
            if (game && game.status !== 'COMPLETED') {
                const statsService = this.getStatsService();
                await statsService?.recordGameAbandoned(gameId);
            }
        } catch (error) {
            logger.warn(`[GameStorage] Failed to record abandoned stats for ${gameId}:`, error);
        }

        // Delete from DO (for ACTIVE/COMPLETED games)
        try {
            await this.remoteStore.deleteGame(gameId);
        } catch (error) {
            logger.warn(`[GameStorage] Error deleting from DO for ${gameId}:`, error);
        }

        // Delete from KV (for PENDING games)
        await this.storage.delete(`its_game:${gameId}`);
    }

    /**
     * List all open games (PENDING status)
     */
    async listOpenGames(): Promise<GameRecord[]> {
        const result = await this.storage.list('its_game:');
        const games: GameRecord[] = [];

        for (const key of result.keys) {
            const game = await this.storage.get<GameRecord>(key.name);
            if (game && game.status === 'PENDING') {
                // Deserialize game state if it exists
                if (game.gameState) {
                    game.gameState = deserializeGameState(game.gameState);
                }
                games.push(game);
            }
        }

        return games.sort((a, b) => b.createdAt - a.createdAt);
    }

    /**
     * Add a player to a game
     */
    async addPlayer(gameId: string, player: PlayerRecord): Promise<void> {
        const game = await this.getGame(gameId);
        if (!game) {
            throw new Error(`Game ${gameId} not found`);
        }

        // Check if player already exists
        if (game.players.some(p => p.playerId === player.playerId)) {
            throw new Error(`Player ${player.playerId} already in game`);
        }

        // Check if game is full
        const maxPlayers = game.gameState?.config.maxPlayers ?? 100;
        if (game.players.length >= maxPlayers) {
            throw new Error('Game is full');
        }

        game.players.push(player);
        await this.saveGame(game);
    }

    /**
     * Remove a player from a game
     */
    async removePlayer(gameId: string, playerId: string): Promise<void> {
        const game = await this.getGame(gameId);
        if (!game) {
            throw new Error(`Game ${gameId} not found`);
        }

        game.players = game.players.filter(p => p.playerId !== playerId);
        await this.saveGame(game);
    }
}
