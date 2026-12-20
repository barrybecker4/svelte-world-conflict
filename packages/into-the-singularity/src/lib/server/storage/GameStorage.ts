/**
 * Game storage service for Into the Singularity
 * Handles persistence of game state with hybrid approach:
 * - PENDING games: Shared game-state store + KV backup (ADR 0015)
 * - ACTIVE/COMPLETED games: DO storage (strongly consistent for gameplay)
 */

import { KVStorageAdapter } from 'multiplayer-framework/server';
import type { GameRecord, PlayerRecord } from '#lib/game/types.js';
import { createRoomCodeRegistry, logger, withRoomCode } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
import { hydrateStoredRecord } from './hydrateStoredRecord';
import { toStoredGameRecord, type StoredGameRecord } from './gameRecordSerialization';

import { WebSocketWorkerGameRecordStore } from './WebSocketWorkerGameRecordStore';
import { GameStatsService } from './GameStatsService';
import { VersionConflictError } from './versionConflict';
import { updateOpenGamesCache, removeFromOpenGamesCache, getOpenGamesCache } from './OpenGamesCache';
import { STALE_ACTIVE_GAME_TIMEOUT_MS } from '#lib/game/constants/index.js';
import {
    getActiveGameIds as getActiveGameIdsFromRegistry,
    addToActiveRegistry as addToActiveRegistryStorage,
    removeFromActiveRegistry as removeFromActiveRegistryStorage
} from './activeGamesRegistry';
import {
    mergeOpenGamesFromCache,
    mergeOpenGamesFromList,
    mergePendingGamesFromDoRegistry
} from './openGamesListBuilder';
import { saveActiveGame, saveCompletedGame, savePendingGame } from './gameStorageSavePaths';
import { itsGameRecordKey, ITS_GAME_RECORD_KEY_PREFIX } from './gameStorageKeys';
import { scheduleStopGameRoom, tryStartGameRoom } from '../game/room/gameRoomClient';
import type { GameRoomEnv } from '../game/room/GameRoom';

export type { StoredGameRecord } from './gameRecordSerialization';
export { toStoredGameRecord } from './gameRecordSerialization';

export { VersionConflictError, throwIfVersionConflict } from './versionConflict';

export interface GameStorageRemoteContext {
    platform: App.Platform | null;
    remoteStore: WebSocketWorkerGameRecordStore;
}

export const roomCodes = createRoomCodeRegistry(WEBSOCKET_CONFIG, 'into-the-singularity', import.meta.env?.DEV ?? false);

export class GameStorage {
    private readonly storage: KVStorageAdapter;
    private readonly remoteContext: GameStorageRemoteContext;

    constructor(storage: KVStorageAdapter, platform?: App.Platform, remoteStore?: WebSocketWorkerGameRecordStore) {
        this.storage = storage;
        this.remoteContext = {
            platform: platform || null,
            remoteStore: remoteStore ?? new WebSocketWorkerGameRecordStore()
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

    /** GameRoom DO worker: use local KV + SHARED_STATE_WORKER_URL for state DO (not production). */
    static createForGameRoom(env: GameRoomEnv): GameStorage {
        const kv = env.INTO_THE_SINGULARITY_KV;
        if (!kv) {
            throw new Error('INTO_THE_SINGULARITY_KV binding not found');
        }
        const storageAdapter = new KVStorageAdapter(kv, 'INTO_THE_SINGULARITY_KV');
        const remoteStore = new WebSocketWorkerGameRecordStore(env.SHARED_STATE_WORKER_URL);
        const platform = { env } as unknown as App.Platform;
        return new GameStorage(storageAdapter, platform, remoteStore);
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
     * Get a game by ID. DO first (ACTIVE), then KV (PENDING).
     * Throws if the DO is reachable but returns an error — only falls back to KV when the DO
     * has no record for this gameId (i.e. PENDING games not yet in the DO).
     */
    async getGame(gameId: string): Promise<GameRecord | null> {
        const remote = await this.loadFromRemote(gameId);
        if (remote) return remote;
        const fromKv = await this.loadFromKv(gameId);
        return fromKv ?? null;
    }

    loadGame(gameId: string): Promise<GameRecord | null> {
        return this.getGame(gameId);
    }

    /** Ensure the GameRoom DO tick loop is running for an ACTIVE game (e.g. after refresh). */
    async ensureGameRoomStarted(game: GameRecord): Promise<boolean> {
        if (game.status !== 'ACTIVE' || !game.gameState) {
            return false;
        }
        return tryStartGameRoom(game, this.remoteContext.platform ?? undefined);
    }

    private async loadFromRemote(gameId: string): Promise<GameRecord | null> {
        const remoteStore = this.remoteContext.remoteStore;
        const remote = await remoteStore.loadGame(gameId);
        if (!remote) return null;
        return hydrateStoredRecord(remote as StoredGameRecord);
    }

    private async loadFromKv(gameId: string): Promise<GameRecord | null> {
        const storage = this.storage;
        const key = itsGameRecordKey(gameId);
        const fromKv = await storage.get<StoredGameRecord>(key);
        if (!fromKv) return null;
        return hydrateStoredRecord(fromKv);
    }

    /**
     * Save a game with optimistic locking
     *
     * Storage strategy:
     * - PENDING games: Shared game-state store + KV backup (ADR 0015)
     * - ACTIVE games: Durable Object (authoritative) + KV mirror of latest save (getGame tries DO first, then KV)
     * - COMPLETED games: Stored in KV only, DO cleared (reduces DO compute/storage; getGame finds via KV)
     *
     * @param expectedLastUpdateAt Optional timestamp for optimistic locking (prevents lost updates)
     */
    saveGame(game: GameRecord, expectedLastUpdateAt?: number): Promise<void> {
        return withRoomCode(roomCodes, game, () => this.persistGame(game, expectedLastUpdateAt));
    }

    private async persistGame(game: GameRecord, expectedLastUpdateAt?: number): Promise<void> {
        let previousStatus: string | undefined;
        if (game.status === 'COMPLETED') {
            const existingGame = await this.getGame(game.gameId);
            previousStatus = existingGame?.status;
        }
        if (game.status === 'PENDING') {
            await savePendingGame(this.getSaveDeps(), game, expectedLastUpdateAt);
            return;
        }
        if (game.status === 'COMPLETED') {
            await saveCompletedGame(this.getSaveDeps(), game, previousStatus);
            scheduleStopGameRoom(game.gameId, this.remoteContext.platform ?? undefined);
            return;
        }
        await saveActiveGame(this.getSaveDeps(), game, expectedLastUpdateAt);
    }

    async deleteGame(gameId: string): Promise<void> {
        scheduleStopGameRoom(gameId, this.remoteContext.platform ?? undefined);
        await this.recordAbandonedIfNotCompleted(gameId);
        await this.deleteGameFromAllStores(gameId);
        await roomCodes.release(gameId);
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
        await storage.delete(itsGameRecordKey(gameId));
    }

    /**
     * List all open games (PENDING status). Merges cache with storage.list to handle KV eventual
     * consistency (cache may be stale when another client created a game).
     */
    async listOpenGames(): Promise<GameRecord[]> {
        const byGameId = new Map<string, GameRecord>();
        const remoteStore = this.remoteContext.remoteStore;
        await mergePendingGamesFromDoRegistry(remoteStore, byGameId);
        const [cached, listResult] = await Promise.all([
            getOpenGamesCache(this.storage),
            this.storage.list(ITS_GAME_RECORD_KEY_PREFIX)
        ]);
        mergeOpenGamesFromCache(byGameId, cached);
        await mergeOpenGamesFromList(byGameId, listResult.keys, key => this.storage.get<StoredGameRecord>(key));
        return Array.from(byGameId.values()).sort((a, b) => b.createdAt - a.createdAt);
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

    private getSaveDeps() {
        const platform = this.remoteContext.platform;
        return {
            storage: this.storage,
            remoteStore: this.remoteContext.remoteStore,
            addToActiveRegistry: (gameId: string) => this.addToActiveRegistry(gameId),
            removeFromActiveRegistry: (gameId: string) => this.removeFromActiveRegistry(gameId),
            recordCompleted: async (game: GameRecord) => {
                const statsService = this.getStatsService();
                await statsService?.recordGameCompleted(game);
            }
        };
    }
}
