/**
 * Game storage service for Into the Singularity
 * Handles persistence of game state with hybrid approach:
 * - PENDING games: KV storage (eventual consistency OK for lobby)
 * - ACTIVE/COMPLETED games: DO storage (strongly consistent for gameplay)
 */

import { KVStorageAdapter } from 'multiplayer-framework/server';
import type { GameRecord, PlayerRecord } from '$lib/game/types';
import { logger } from 'multiplayer-framework/shared';
import { isConnectionError } from '../networkUtils';
import { isKvFallbackAllowed } from '../runtimeUtils';
import { serializeGameState } from '$lib/game/state/gameStateSerializer';
import { hydrateStoredRecord } from './hydrateStoredRecord';
import {
    toStoredGameRecord,
    type StoredGameRecord
} from './gameRecordSerialization';

import { WebSocketWorkerGameRecordStore } from './WebSocketWorkerGameRecordStore';
import { GameStatsService } from './GameStatsService';
import { isRemoteVersionConflictError } from './versionConflict';
import {
    updateOpenGamesCache,
    removeFromOpenGamesCache,
    getOpenGamesCache,
    type OpenGamesList
} from './OpenGamesCache';
import { STALE_ACTIVE_GAME_TIMEOUT_MS } from '$lib/game/constants';
import {
    getActiveGameIds as getActiveGameIdsFromRegistry,
    addToActiveRegistry as addToActiveRegistryStorage,
    removeFromActiveRegistry as removeFromActiveRegistryStorage
} from './activeGamesRegistry';

export type { StoredGameRecord } from './gameRecordSerialization';
export { toStoredGameRecord } from './gameRecordSerialization';

/**
 * If error is a remote version conflict, throw VersionConflictError. Otherwise do nothing.
 */
export function throwIfVersionConflict(
    error: unknown,
    gameId: string,
    expectedLastUpdateAt?: number
): void {
    if (isRemoteVersionConflictError(error)) {
        throw new VersionConflictError(
            gameId,
            error.expectedLastUpdateAt ?? expectedLastUpdateAt ?? 0,
            error.actualLastUpdateAt ?? 0,
            'Game was modified by another request. Please retry.'
        );
    }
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

export interface GameStorageRemoteContext {
    platform: App.Platform | null;
    remoteStore: WebSocketWorkerGameRecordStore;
}

export class GameStorage {
    private readonly storage: KVStorageAdapter;
    private readonly remoteContext: GameStorageRemoteContext;

    constructor(storage: KVStorageAdapter, platform?: App.Platform) {
        this.storage = storage;
        this.remoteContext = {
            platform: platform || null,
            remoteStore: new WebSocketWorkerGameRecordStore()
        };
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
        const platform = this.remoteContext.platform;
        if (!platform) return null;
        return GameStatsService.create(platform);
    }

    async getActiveGameIds(): Promise<string[]> {
        return getActiveGameIdsFromRegistry(this.storage);
    }

    async addToActiveRegistry(gameId: string): Promise<void> {
        await addToActiveRegistryStorage(this.storage, gameId);
    }

    async removeFromActiveRegistry(gameId: string): Promise<void> {
        await removeFromActiveRegistryStorage(this.storage, gameId);
    }

    async cleanupStaleActiveGames(): Promise<void> {
        const gameIds = await this.getActiveGameIds();
        if (!gameIds.length) return;
        const now = Date.now();
        for (const gameId of gameIds) {
            await this.tryCleanStaleGame(gameId, now);
        }
    }

    private async tryCleanStaleGame(gameId: string, now: number): Promise<void> {
        try {
            const meta = await this.getGameMeta(gameId);
            if (!meta || now - meta.lastUpdateAt < STALE_ACTIVE_GAME_TIMEOUT_MS) return;
            await this.deleteGame(gameId);
        } catch (error) {
            logger.warn(`[GameStorage] Error cleaning stale game ${gameId}:`, error);
        }
    }

    /**
     * Load only lastUpdateAt (GET /state?meta=1).
     * Avoids loading full game record; use when only version/timestamp is needed.
     */
    async getGameMeta(gameId: string): Promise<{ lastUpdateAt: number } | null> {
        try {
            return await this.remoteContext.remoteStore.loadGameMeta(gameId);
        } catch {
            return null;
        }
    }

    /**
     * Get a game by ID. DO first (ACTIVE), then KV (PENDING). Same pattern as galactic-conflict.
     */
    async getGame(gameId: string): Promise<GameRecord | null> {
        const remote = await this.loadFromRemote(gameId);
        if (remote) return remote;
        const fromKv = await this.loadFromKv(gameId);
        return fromKv ?? null;
    }

    private async loadFromRemote(gameId: string): Promise<GameRecord | null> {
        try {
            const remoteStore = this.remoteContext.remoteStore;
            const remote = await remoteStore.loadGame(gameId);
            if (!remote) return null;
            return hydrateStoredRecord(remote as StoredGameRecord);
        } catch (error) {
            if (!isConnectionError(error)) {
                logger.warn(`[GameStorage] Error loading from DO for ${gameId}:`, error);
            }
            return null;
        }
    }

    private async loadFromKv(gameId: string): Promise<GameRecord | null> {
        const storage = this.storage;
        const key = `its_game:${gameId}`;
        const fromKv = await storage.get<StoredGameRecord>(key);
        if (!fromKv) return null;
        return hydrateStoredRecord(fromKv);
    }

    /**
     * Save a game with optimistic locking
     *
     * Storage strategy:
     * - PENDING games: Stored in KV only (eventual consistency OK for lobby)
     * - ACTIVE games: Stored in DO only (strongly consistent)
     * - COMPLETED games: Stored in KV only, DO cleared (reduces DO compute/storage; getGame finds via KV)
     *
     * @param expectedLastUpdateAt Optional timestamp for optimistic locking (prevents lost updates)
     */
    async saveGame(game: GameRecord, expectedLastUpdateAt?: number): Promise<void> {
        let previousStatus: string | undefined;
        if (game.status === 'COMPLETED') {
            const existingGame = await this.getGame(game.gameId);
            previousStatus = existingGame?.status;
        }
        if (game.status === 'PENDING') {
            await this.savePendingGame(game);
            return;
        }
        if (game.status === 'COMPLETED') {
            await this.saveCompletedGame(game, previousStatus);
            return;
        }
        await this.saveActiveGame(game, expectedLastUpdateAt);
    }

    private async savePendingGame(game: GameRecord): Promise<void> {
        const stored = toStoredGameRecord(game);
        const kvKey = `its_game:${game.gameId}`;
        const storage = this.storage;
        await storage.put<StoredGameRecord>(kvKey, stored);
        await updateOpenGamesCache(game, storage);
        const remoteStore = this.remoteContext.remoteStore;
        try {
            await remoteStore.saveGame(game.gameId, stored as unknown as GameRecord, undefined);
            await remoteStore.addToLobbyRegistry(game.gameId);
        } catch (error) {
            if (!isConnectionError(error)) {
                logger.warn('[GameStorage] Failed to persist PENDING to DO:', error);
            }
        }
    }

    private async saveCompletedGame(game: GameRecord, previousStatus: string | undefined): Promise<void> {
        await this.removeFromActiveRegistry(game.gameId);
        const kvKey = `its_game:${game.gameId}`;
        await this.storage.put<StoredGameRecord>(kvKey, toStoredGameRecord(game));
        const remoteStore = this.remoteContext.remoteStore;
        await remoteStore.removeFromLobbyRegistry(game.gameId);
        try {
            await remoteStore.deleteGame(game.gameId);
        } catch (error) {
            logger.warn(`[GameStorage] Error deleting from DO for completed game ${game.gameId}:`, error);
        }
        if (previousStatus !== 'COMPLETED') {
            const statsService = this.getStatsService();
            await statsService?.recordGameCompleted(game);
        }
    }

    private async saveActiveGame(game: GameRecord, expectedLastUpdateAt?: number): Promise<void> {
        const remoteStore = this.remoteContext.remoteStore;
        const storage = this.storage;
        try {
            const serializedState = game.gameState ? serializeGameState(game.gameState) : null;
            const gameToSave = {
                ...game,
                gameState: serializedState,
                lastUpdateAt: game.lastUpdateAt || Date.now()
            };
            const saved = await remoteStore.saveGame(game.gameId, gameToSave as GameRecord, expectedLastUpdateAt);
            game.lastUpdateAt = saved.lastUpdateAt;
            await removeFromOpenGamesCache(game.gameId, storage);
            await remoteStore.removeFromLobbyRegistry(game.gameId);
            await this.addToActiveRegistry(game.gameId);
            try {
                await storage.delete(`its_game:${game.gameId}`);
            } catch (error) {
                logger.warn(`[GameStorage] Failed to delete stale KV record for ${game.gameId}:`, error);
            }
        } catch (error) {
            throwIfVersionConflict(error, game.gameId, expectedLastUpdateAt);
            if (!isKvFallbackAllowed()) throw error;
            if (isConnectionError(error)) {
                logger.debug(
                    `[GameStorage] DO not available for ${game.gameId}, using KV fallback. ` +
                        `Start the websocket worker (npm run dev:websocket) for strongly-consistent storage.`
                );
            } else {
                logger.warn(`[GameStorage] DO save failed for ${game.gameId}, falling back to KV.`, error);
            }
            await storage.put<StoredGameRecord>(`its_game:${game.gameId}`, toStoredGameRecord(game));
        }
    }

    async deleteGame(gameId: string): Promise<void> {
        await this.recordAbandonedIfNotCompleted(gameId);
        await this.deleteGameFromAllStores(gameId);
    }

    private async recordAbandonedIfNotCompleted(gameId: string): Promise<void> {
        try {
            const game = await this.getGame(gameId);
            if (!game || game.status === 'COMPLETED') return;
            const statsService = this.getStatsService();
            await statsService?.recordGameAbandoned(game);
        } catch (error) {
            logger.warn(`[GameStorage] Failed to record abandoned stats for ${gameId}:`, error);
        }
    }

    private async deleteGameFromAllStores(gameId: string): Promise<void> {
        const remoteStore = this.remoteContext.remoteStore;
        const storage = this.storage;
        try {
            await remoteStore.deleteGame(gameId);
        } catch (error) {
            logger.warn(`[GameStorage] Error deleting from DO for ${gameId}:`, error);
        }
        await removeFromOpenGamesCache(gameId, storage);
        await remoteStore.removeFromLobbyRegistry(gameId);
        await this.removeFromActiveRegistry(gameId);
        await storage.delete(`its_game:${gameId}`);
    }

    /**
     * List all open games (PENDING status). Merges cache with storage.list to handle KV eventual
     * consistency (cache may be stale when another client created a game).
     */
    async listOpenGames(): Promise<GameRecord[]> {
        const byGameId = new Map<string, GameRecord>();
        const remoteStore = this.remoteContext.remoteStore;
        await this.mergePendingGamesFromDoRegistry(remoteStore, byGameId);
        const [cached, listResult] = await Promise.all([
            getOpenGamesCache(this.storage),
            this.storage.list('its_game:')
        ]);
        this.mergeOpenGamesFromCache(byGameId, cached);
        await this.mergeOpenGamesFromList(byGameId, listResult.keys);
        return Array.from(byGameId.values()).sort((a, b) => b.createdAt - a.createdAt);
    }

    private async mergePendingGamesFromDoRegistry(
        remoteStore: WebSocketWorkerGameRecordStore,
        byGameId: Map<string, GameRecord>
    ): Promise<void> {
        const doRegistry = await remoteStore.loadLobbyRegistry();
        if (!doRegistry?.gameIds?.length) return;
        for (const gid of doRegistry.gameIds) {
            if (byGameId.has(gid)) continue;
            const game = await remoteStore.loadGame(gid);
            if (!game || game.status !== 'PENDING') continue;
            const hydrated = hydrateStoredRecord(game as StoredGameRecord);
            byGameId.set(hydrated.gameId, hydrated);
        }
    }

    private mergeOpenGamesFromCache(
        byGameId: Map<string, GameRecord>,
        cached: OpenGamesList | null
    ): void {
        if (!cached?.games?.length) return;
        for (const g of cached.games) {
            byGameId.set(g.gameId, {
                gameId: g.gameId,
                status: 'PENDING',
                players: g.players ?? [],
                createdAt: g.createdAt,
                lastUpdateAt: cached.lastUpdated,
                pendingConfiguration: g.pendingConfiguration
            } as GameRecord);
        }
    }

    private async mergeOpenGamesFromList(
        byGameId: Map<string, GameRecord>,
        keys: { name: string }[]
    ): Promise<void> {
        const prefix = 'its_game:';
        const storage = this.storage;
        for (const key of keys) {
            const gameId = key.name.startsWith(prefix) ? key.name.slice(prefix.length) : key.name;
            if (byGameId.has(gameId)) continue;
            const game = await storage.get<StoredGameRecord>(key.name);
            if (!game || game.status !== 'PENDING') continue;
            const hydrated = hydrateStoredRecord(game);
            byGameId.set(hydrated.gameId, hydrated);
        }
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
