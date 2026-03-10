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
import { isLocalNodeDev } from '../runtimeUtils';
import { deserializeGameState } from '$lib/game/state/gameStateDeserializer';
import { serializeGameState } from '$lib/game/state/gameStateSerializer';
import { WebSocketWorkerGameRecordStore } from './WebSocketWorkerGameRecordStore';
import { GameStatsService } from './GameStatsService';
import { isRemoteVersionConflictError } from './versionConflict';
import {
    updateOpenGamesCache,
    removeFromOpenGamesCache,
    getOpenGamesCache
} from './OpenGamesCache';
import { STALE_ACTIVE_GAME_TIMEOUT_MS } from '$lib/game/constants';

export interface StoredGameRecord extends Omit<GameRecord, 'gameState' | 'playerSetups'> {
    gameState?: GameState | GameStateData | null;
    playerSetups?: Record<number, unknown> | Map<number, unknown>;
}

/** Build KV-serializable record for PENDING writes and local-dev fallback. */
export function toStoredGameRecord(game: GameRecord): StoredGameRecord {
    return {
        ...game,
        lastUpdateAt: game.lastUpdateAt || Date.now(),
        gameState: game.gameState ? serializeGameState(game.gameState) : null,
        playerSetups: game.playerSetups ? Object.fromEntries(game.playerSetups) : undefined
    };
}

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

/** True only in local Node dev when ALLOW_KV_FALLBACK is set; otherwise fail fast. */
function allowKVFallback(): boolean {
    if (!isLocalNodeDev()) return false;
    const global = typeof globalThis !== 'undefined' ? globalThis : undefined;
    const cast = global as unknown as { process?: { env?: Record<string, string> } };
    const processObj = cast?.process;
    const env = processObj?.env;
    return env?.ALLOW_KV_FALLBACK === 'true';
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

const ACTIVE_GAMES_REGISTRY_KEY = 'its_active_games';

interface ActiveGamesRegistry {
    gameIds: string[];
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
        const reg = await this.storage.get<ActiveGamesRegistry>(ACTIVE_GAMES_REGISTRY_KEY);
        return Array.isArray(reg?.gameIds) ? reg.gameIds : [];
    }

    async addToActiveRegistry(gameId: string): Promise<void> {
        const reg = await this.storage.get<ActiveGamesRegistry>(ACTIVE_GAMES_REGISTRY_KEY);
        const gameIds = Array.isArray(reg?.gameIds) ? reg.gameIds : [];
        if (gameIds.includes(gameId)) return;
        gameIds.push(gameId);
        await this.storage.put(ACTIVE_GAMES_REGISTRY_KEY, { gameIds });
    }

    async removeFromActiveRegistry(gameId: string): Promise<void> {
        const reg = await this.storage.get<ActiveGamesRegistry>(ACTIVE_GAMES_REGISTRY_KEY);
        if (!reg?.gameIds?.length) return;
        const gameIds = reg.gameIds.filter(id => id !== gameId);
        if (gameIds.length === reg.gameIds.length) return;
        await this.storage.put(ACTIVE_GAMES_REGISTRY_KEY, { gameIds });
    }

    /**
     * Delete ACTIVE games that have had no activity for STALE_ACTIVE_GAME_TIMEOUT_MS.
     * Call when loading historical stats so abandoned games are recorded and players appear in "Who Played".
     */
    async cleanupStaleActiveGames(): Promise<void> {
        const gameIds = await this.getActiveGameIds();
        if (!gameIds.length) return;
        const now = Date.now();
        for (const gameId of gameIds) {
            try {
                const meta = await this.getGameMeta(gameId);
                if (!meta || now - meta.lastUpdateAt < STALE_ACTIVE_GAME_TIMEOUT_MS) continue;
                await this.deleteGame(gameId);
                logger.debug(`[GameStorage] Cleaned up stale ACTIVE game ${gameId}`);
            } catch (error) {
                logger.warn(`[GameStorage] Error cleaning stale game ${gameId}:`, error);
            }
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
        try {
            const remote = await this.remoteContext.remoteStore.loadGame(gameId);
            if (remote) {
                if (remote.gameState) {
                    remote.gameState = deserializeGameState(remote.gameState as GameStateData | GameState);
                }
                if (
                    remote.playerSetups &&
                    typeof remote.playerSetups === 'object' &&
                    !(remote.playerSetups instanceof Map)
                ) {
                    remote.playerSetups = new Map(
                        Object.entries(remote.playerSetups).map(([k, v]) => [Number(k), v])
                    ) as GameRecord['playerSetups'];
                }
                return remote as GameRecord;
            }
        } catch (error) {
            if (!isConnectionError(error)) {
                logger.warn(`[GameStorage] Error loading from DO for ${gameId}:`, error);
            }
        }

        const fromKv = await this.storage.get<StoredGameRecord>(`its_game:${gameId}`);
        if (fromKv) {
            if (fromKv.gameState) {
                fromKv.gameState = deserializeGameState(fromKv.gameState);
            }
            if (
                fromKv.playerSetups &&
                typeof fromKv.playerSetups === 'object' &&
                !(fromKv.playerSetups instanceof Map)
            ) {
                fromKv.playerSetups = new Map(
                    Object.entries(fromKv.playerSetups).map(([k, v]) => [Number(k), v])
                ) as GameRecord['playerSetups'];
            }
            return fromKv as GameRecord;
        }

        return null;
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
        // Only load the existing record when we need to detect a COMPLETED transition (for stats).
        // Avoid loading the full game state on every tick save — it is large and creates heap pressure.
        let previousStatus: string | undefined;
        if (game.status === 'COMPLETED') {
            const existingGame = await this.getGame(game.gameId);
            previousStatus = existingGame?.status;
        }

        if (game.status === 'PENDING') {
            const stored = toStoredGameRecord(game);
            const kvKey = `its_game:${game.gameId}`;
            await this.storage.put<StoredGameRecord>(kvKey, stored);
            const verifyRead = await this.storage.get<StoredGameRecord>(kvKey);
            const kvVerified = !!verifyRead && !!verifyRead.gameId;
            await updateOpenGamesCache(game, this.storage);
            let doSuccess = false;
            try {
                await this.remoteContext.remoteStore.saveGame(
                    game.gameId,
                    stored as unknown as GameRecord,
                    undefined
                );
                doSuccess = true;
                await this.remoteContext.remoteStore.addToLobbyRegistry(game.gameId);
            } catch (error) {
                if (!isConnectionError(error)) {
                    logger.warn('[GameStorage] Failed to persist PENDING to DO:', error);
                }
            }
            return;
        }

        if (game.status === 'COMPLETED') {
            await this.removeFromActiveRegistry(game.gameId);
            // Persist to KV so getGame() finds it after we clear DO; then clear DO to free storage and reduce requests.
            await this.storage.put<StoredGameRecord>(`its_game:${game.gameId}`, toStoredGameRecord(game));
            await this.remoteContext.remoteStore.removeFromLobbyRegistry(game.gameId);
            try {
                await this.remoteContext.remoteStore.deleteGame(game.gameId);
            } catch (error) {
                logger.warn(`[GameStorage] Error deleting from DO for completed game ${game.gameId}:`, error);
            }
            if (previousStatus !== 'COMPLETED') {
                const statsService = this.getStatsService();
                await statsService?.recordGameCompleted(game);
            }
            return;
        }

        // ACTIVE games: write to DO only (strongly consistent)
        try {
            // Ensure game state is serialized before sending to DO (GameStateData is JSON-serializable)
            const serializedState = game.gameState ? serializeGameState(game.gameState) : null;
            const gameToSave = {
                ...game,
                gameState: serializedState,
                lastUpdateAt: game.lastUpdateAt || Date.now()
            };

            const saved = await this.remoteContext.remoteStore.saveGame(game.gameId, gameToSave as GameRecord, expectedLastUpdateAt);
            game.lastUpdateAt = saved.lastUpdateAt;

            await removeFromOpenGamesCache(game.gameId, this.storage);
            await this.remoteContext.remoteStore.removeFromLobbyRegistry(game.gameId);
            await this.addToActiveRegistry(game.gameId);
            try {
                await this.storage.delete(`its_game:${game.gameId}`);
            } catch (error) {
                logger.warn(`[GameStorage] Failed to delete stale KV record for ${game.gameId}:`, error);
            }
        } catch (error) {
            throwIfVersionConflict(error, game.gameId, expectedLastUpdateAt);

            // Optional KV fallback only when explicitly enabled (ALLOW_KV_FALLBACK=true) in local Node dev.
            // Default is fail fast so DO unavailability surfaces immediately.
            if (allowKVFallback()) {
                if (isConnectionError(error)) {
                    logger.debug(
                        `[GameStorage] DO not available for ${game.gameId}, using KV fallback. ` +
                            `Start the websocket worker (npm run dev:websocket) for strongly-consistent storage.`
                    );
                } else {
                    logger.warn(`[GameStorage] DO save failed for ${game.gameId}, falling back to KV.`, error);
                }
                await this.storage.put<StoredGameRecord>(`its_game:${game.gameId}`, toStoredGameRecord(game));
                return;
            }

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
                await statsService?.recordGameAbandoned(game);
            }
        } catch (error) {
            logger.warn(`[GameStorage] Failed to record abandoned stats for ${gameId}:`, error);
        }

        // Delete from DO (for ACTIVE/COMPLETED games)
        try {
            await this.remoteContext.remoteStore.deleteGame(gameId);
        } catch (error) {
            logger.warn(`[GameStorage] Error deleting from DO for ${gameId}:`, error);
        }

        await removeFromOpenGamesCache(gameId, this.storage);
        await this.remoteContext.remoteStore.removeFromLobbyRegistry(gameId);
        await this.removeFromActiveRegistry(gameId);
        await this.storage.delete(`its_game:${gameId}`);
    }

    /**
     * List all open games (PENDING status). Merges cache with storage.list to handle KV eventual
     * consistency (cache may be stale when another client created a game).
     */
    async listOpenGames(): Promise<GameRecord[]> {
        const byGameId = new Map<string, GameRecord>();
        const doRegistry = await this.remoteContext.remoteStore.loadLobbyRegistry();
        if (doRegistry?.gameIds?.length) {
            for (const gid of doRegistry.gameIds) {
                if (byGameId.has(gid)) continue;
                const game = await this.remoteContext.remoteStore.loadGame(gid);
                if (game && game.status === 'PENDING') {
                    if (game.gameState) {
                        game.gameState = deserializeGameState(game.gameState as GameStateData | GameState);
                    }
                    if (
                        game.playerSetups &&
                        typeof game.playerSetups === 'object' &&
                        !(game.playerSetups instanceof Map)
                    ) {
                        game.playerSetups = new Map(
                            Object.entries(game.playerSetups).map(([k, v]) => [Number(k), v])
                        ) as GameRecord['playerSetups'];
                    }
                    byGameId.set(game.gameId, game);
                }
            }
        }
        const [cached, listResult] = await Promise.all([
            getOpenGamesCache(this.storage),
            this.storage.list('its_game:')
        ]);
        if (cached?.games?.length) {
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
        const prefix = 'its_game:';
        for (const key of listResult.keys) {
            const gameId = key.name.startsWith(prefix) ? key.name.slice(prefix.length) : key.name;
            if (byGameId.has(gameId)) continue;
            const game = await this.storage.get<StoredGameRecord>(key.name);
            if (game && game.status === 'PENDING') {
                if (game.gameState) {
                    game.gameState = deserializeGameState(game.gameState);
                }
                if (
                    game.playerSetups &&
                    typeof game.playerSetups === 'object' &&
                    !(game.playerSetups instanceof Map)
                ) {
                    game.playerSetups = new Map(
                        Object.entries(game.playerSetups).map(([k, v]) => [Number(k), v])
                    );
                }
                byGameId.set(game.gameId, game as GameRecord);
            }
        }
        const final = Array.from(byGameId.values()).sort((a, b) => b.createdAt - a.createdAt);
        return final;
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
