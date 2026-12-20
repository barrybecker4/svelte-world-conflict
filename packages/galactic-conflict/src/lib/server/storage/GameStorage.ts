/**
 * GameStorage - Persistence layer for Galactic Conflict games
 */

import type { Player } from '#lib/game/entities/gameTypes.js';
import { KVStorage } from './KVStorage';
import { GameStatsService } from './GameStatsService';
import { GALACTIC_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import {
    logger,
    assertPendingVersionUnchanged,
    bumpPendingLastUpdateAt,
    VersionConflictError as FrameworkVersionConflictError,
    withPendingGameSaveLock,
    createRoomCodeRegistry,
    withRoomCode,
    createWorkerGameRecordStore,
    persistPendingLobbyRecord,
    type WorkerGameRecordStore
} from 'multiplayer-framework/shared';
import { deleteStaleGames } from './deleteStaleGames';
import {
    getOpenGamesCache,
    saveOpenGamesCache,
    OPEN_GAMES_KEY,
    createGameInfo,
    type OpenGamesList
} from './OpenGamesCache';
import { getActiveGamesCache, saveActiveGamesCache, removeFromActiveGamesCache } from './ActiveGamesCache';
import {
    addPlayerToGame as addPlayerToGameOp,
    removePlayerFromGame as removePlayerFromGameOp,
    canGameStart as canGameStartOp
} from './GameRecordOperations';
import type { GameRecord } from './types';
import { GameCacheCoordinator } from './GameCacheCoordinator';
import { GameStatusHandler } from './GameStatusHandler';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';

const GAME_KEY_PREFIX = 'gc_game:';

export type { GameRecord };

export const roomCodes = createRoomCodeRegistry(WEBSOCKET_CONFIG, 'galactic-conflict', import.meta.env.DEV);

export class GameStorage {
    private storage: KVStorage;
    private platform: App.Platform;
    private cacheCoordinator: GameCacheCoordinator;
    private statusHandler: GameStatusHandler;
    private remoteStore: WorkerGameRecordStore<GameRecord>;

    constructor(platform: App.Platform) {
        this.storage = new KVStorage(platform);
        this.platform = platform;
        this.remoteStore = createWorkerGameRecordStore<GameRecord>({
            websocketConfig: WEBSOCKET_CONFIG,
            useLocal: () => !!(import.meta.env.DEV ?? false)
        });

        // Initialize cache coordinator and status handler
        this.cacheCoordinator = new GameCacheCoordinator(this.storage);
        const statsService = this.getStatsService();
        this.statusHandler = new GameStatusHandler(
            this.cacheCoordinator,
            statsService,
            this.platform.env?.AUTH_KV
        );
    }

    static create(platform: App.Platform): GameStorage {
        return new GameStorage(platform);
    }

    /**
     * Get the stats service instance
     */
    private getStatsService(): GameStatsService | null {
        if (!this.platform) {
            return null;
        }
        return GameStatsService.create(this.platform);
    }

    /**
     * Save a game record with optimistic locking
     * Throws VersionConflictError if the game was modified by another request
     *
     * Storage strategy:
     * - PENDING games: Shared game-state store + KV backup (ADR 0015)
     * - ACTIVE games: Stored in DO only (strongly consistent)
     * - COMPLETED games: Stored in KV only, DO cleared (reduces DO compute/storage; loadGame finds via KV)
     */
    saveGame(game: GameRecord, expectedLastUpdateAt?: number): Promise<void> {
        return withRoomCode(roomCodes, game, () => this.persistGame(game, expectedLastUpdateAt));
    }

    private async persistGame(game: GameRecord, expectedLastUpdateAt?: number): Promise<void> {
        const key = `${GAME_KEY_PREFIX}${game.gameId}`;
        const existingKv = await this.loadGameFromKVOnly(game.gameId);

        if (game.status === 'PENDING') {
            game.hostSlotIndex ??= game.players.find(p => !p.isAI)?.slotIndex;
            await withPendingGameSaveLock(game.gameId, async () => {
                const freshKv = await this.loadGameFromKVOnly(game.gameId);
                if (expectedLastUpdateAt !== undefined) {
                    assertPendingVersionUnchanged(expectedLastUpdateAt, freshKv);
                }
                bumpPendingLastUpdateAt(game);
                await persistPendingLobbyRecord({
                    game,
                    expectedLastUpdateAt,
                    putKv: g => this.storage.put(key, g),
                    remote: this.remoteStore,
                    bestEffortRemote: true
                });
                await this.cacheCoordinator.onGameSaved(game, freshKv?.status);
                await this.statusHandler.handleStatusChange(game, freshKv?.status);
            });
            return;
        }

        // COMPLETED games: persist to KV and clear DO so loadGame uses KV only
        if (game.status === 'COMPLETED') {
            await this.storage.put(key, game);
            try {
                await this.remoteStore.deleteGame(game.gameId);
            } catch (error) {
                logger.warn(`[GameStorage] Error deleting from DO for completed game ${game.gameId}:`, error);
            }
            await this.cacheCoordinator.onGameSaved(game, existingKv?.status);
            await this.statusHandler.handleStatusChange(game, existingKv?.status);
            return;
        }

        // ACTIVE games: write to DO only (strongly consistent)
        try {
            await this.remoteStore.saveGame(game.gameId, game, expectedLastUpdateAt);
        } catch (error) {
            // Translate remote version conflicts into our standard error type
            if (error instanceof Error && (error as any).name === 'RemoteVersionConflict') {
                throw new VersionConflictError(
                    game.gameId,
                    (error as any).expectedLastUpdateAt ?? expectedLastUpdateAt ?? 0,
                    (error as any).actualLastUpdateAt ?? existingKv?.lastUpdateAt ?? 0,
                    'Game was modified by another request. Please retry.'
                );
            }
            // Fail fast - no fallbacks
            throw error;
        }

        // Delegate cache updates and status change handling
        await this.cacheCoordinator.onGameSaved(game, existingKv?.status);
        await this.statusHandler.handleStatusChange(game, existingKv?.status);
    }

    /**
     * Load a game record
     *
     * Storage strategy:
     * - COMPLETED: KV wins
     * - ACTIVE / PENDING: Shared game-state store when present (ADR 0015), else KV
     */
    async loadGame(gameId: string): Promise<GameRecord | null> {
        const kvRecord = await this.loadGameFromKVOnly(gameId);

        if (kvRecord?.status === 'COMPLETED') {
            return kvRecord;
        }

        try {
            const remote = await this.remoteStore.loadGame(gameId);
            if (remote) return remote;
        } catch (error) {
            throw error;
        }

        return kvRecord;
    }

    /**
     * Load a game record from KV only (optimized for cache validation)
     * Avoids DO /state calls when validating cached PENDING games
     */
    private async loadGameFromKVOnly(gameId: string): Promise<GameRecord | null> {
        const key = `${GAME_KEY_PREFIX}${gameId}`;
        return await this.storage.get<GameRecord>(key);
    }

    /**
     * Delete a game record
     *
     * Deletes from both KV (for PENDING games) and DO (for ACTIVE/COMPLETED games)
     */
    async deleteGame(gameId: string): Promise<void> {
        const key = `${GAME_KEY_PREFIX}${gameId}`;

        // Try to delete from DO (for ACTIVE/COMPLETED games)
        // Fail fast on errors - don't silently ignore
        try {
            await this.remoteStore.deleteGame(gameId);
        } catch (error) {
            // If DO delete fails, still try KV delete (game might be PENDING)
            // But log the error for visibility
            logger.warn(`[GameStorage] DO delete failed for game ${gameId}, continuing with KV delete:`, error);
        }

        // Delete from KV (for PENDING games, or as cleanup)
        await this.storage.delete(key);
        await Promise.all([this.cacheCoordinator.onGameDeleted(gameId), roomCodes.release(gameId)]);
    }

    /**
     * List all games (with optional status filter)
     * Optimized to reduce KV reads when possible
     */
    async listGames(status?: 'PENDING' | 'ACTIVE' | 'COMPLETED'): Promise<GameRecord[]> {
        // For PENDING games, use cached open games list if available
        if (status === 'PENDING') {
            return await this.getOpenGames();
        }

        // For ACTIVE games, use cached active games list if available
        if (status === 'ACTIVE') {
            return await this.getActiveGames();
        }

        // For other statuses (COMPLETED or no filter), we need to list all keys and read each game
        const result = await this.storage.list(GAME_KEY_PREFIX);
        const games: GameRecord[] = [];

        for (const key of result.keys) {
            const game = await this.storage.get<GameRecord>(key.name);
            if (game && (!status || game.status === status)) {
                games.push(game);
            }
        }

        return games;
    }

    /**
     * Check if a game is stale (created too long ago)
     */
    private isGameStale(createdAt: number, staleThreshold: number): boolean {
        return createdAt < staleThreshold;
    }

    /**
     * Check if a game has open slots that are actually available
     * A slot is available if it's marked as 'Open' AND no player has taken it
     */
    private hasOpenSlots(game: GameRecord | OpenGamesList['games'][0]): boolean {
        const config = 'pendingConfiguration' in game ? game.pendingConfiguration : game.pendingConfiguration;
        if (!config?.playerSlots) return false;

        const players =
            ('players' in game ? game.players : (game as OpenGamesList['games'][0]).players) ?? [];

        // Check if there's at least one slot that is:
        // 1. Marked as 'Open'
        // 2. Not already taken by a player
        return config.playerSlots.some(slot => {
            if (slot.type !== 'Open') return false;
            // Verify no player has taken this slot
            return !players.some(p => p.slotIndex === slot.slotIndex);
        });
    }

    /**
     * Create minimal GameRecord from cached game info
     */
    private createGameRecordFromCache(gameInfo: OpenGamesList['games'][0]): GameRecord {
        return {
            gameId: gameInfo.gameId,
            roomCode: gameInfo.roomCode,
            hostSlotIndex: gameInfo.hostSlotIndex,
            status: 'PENDING',
            createdAt: gameInfo.createdAt,
            lastUpdateAt: gameInfo.createdAt,
            players: gameInfo.players || [],
            gameType: gameInfo.gameType,
            pendingConfiguration: gameInfo.pendingConfiguration
        };
    }

    /**
     * Get open games from cache
     */
    private async getOpenGamesFromCache(staleThreshold: number): Promise<GameRecord[] | null> {
        try {
            const cachedList = await getOpenGamesCache(this.storage);

            if (!cachedList || cachedList.games.length === 0) {
                return null;
            }

            const now = Date.now();
            // Grace period for recently cached games to handle KV eventual consistency
            // Cloudflare KV can take up to 60 seconds for global consistency, but typically 10-30 seconds
            // We use 30 seconds to account for production edge cases
            const KV_CONSISTENCY_GRACE_PERIOD_MS = 30 * 1000; // 30 seconds
            const validGames: GameRecord[] = [];
            const gamesStillOpen: typeof cachedList.games = [];
            const staleGameIds: string[] = [];

            for (const gameInfo of cachedList.games) {
                // Check if game is stale (created too long ago)
                if (this.isGameStale(gameInfo.createdAt, staleThreshold)) {
                    logger.debug(`Game ${gameInfo.gameId} is stale (created ${now - gameInfo.createdAt}ms ago)`);
                    staleGameIds.push(gameInfo.gameId);
                    continue;
                }

                // Handle KV eventual consistency: trust cache for recently added games
                // Skip KV validation entirely for games added to cache within grace period
                const cacheLastUpdated = cachedList.lastUpdated || 0;
                const timeSinceCacheUpdate = now - cacheLastUpdated;
                const wasRecentlyAddedToCache = timeSinceCacheUpdate < KV_CONSISTENCY_GRACE_PERIOD_MS;

                // For recently cached games, trust the cache without KV validation
                // This avoids KV eventual consistency issues where the game might not be readable yet
                if (wasRecentlyAddedToCache) {
                    logger.debug(
                        `Game ${gameInfo.gameId} recently added to cache (${timeSinceCacheUpdate}ms ago), trusting cache without KV validation`
                    );
                    const cachedGameRecord = this.createGameRecordFromCache(gameInfo);
                    if (this.hasOpenSlots(cachedGameRecord)) {
                        validGames.push(cachedGameRecord);
                        gamesStillOpen.push(gameInfo);
                    }
                    continue;
                }

                // For older cached games, validate by loading from KV
                // Open-list prune: KV is enough for list UX; waiting rooms use DO-authoritative loadGame
                // This reduces unnecessary network traffic for completed/deleted games
                const actualGame = await this.loadGameFromKVOnly(gameInfo.gameId);

                if (!actualGame) {
                    logger.debug(`Game ${gameInfo.gameId} no longer exists in KV`);
                    continue;
                }

                if (actualGame.status !== 'PENDING') {
                    logger.debug(`Game ${gameInfo.gameId} is no longer PENDING (status: ${actualGame.status})`);
                    continue;
                }

                // Check if still has open slots that are actually available
                if (this.hasOpenSlots(actualGame)) {
                    validGames.push(actualGame);
                    // Update cache entry with latest game data
                    gamesStillOpen.push(createGameInfo(actualGame));
                } else {
                    logger.debug(`Game ${gameInfo.gameId} no longer has available open slots`);
                }
            }

            // Delete stale games
            await deleteStaleGames(staleGameIds, this);

            // Update cache if entries changed
            if (gamesStillOpen.length !== cachedList.games.length) {
                await this.storage.put(OPEN_GAMES_KEY, {
                    games: gamesStillOpen,
                    lastUpdated: Date.now()
                });
            }

            return validGames;
        } catch (error) {
            logger.warn('Error reading cached open games list, falling back to full scan:', error);
            return null;
        }
    }

    /**
     * Get open games from full scan (fallback)
     */
    private async getOpenGamesFromFullScan(staleThreshold: number): Promise<GameRecord[]> {
        const now = Date.now();
        const result = await this.storage.list(GAME_KEY_PREFIX);
        const openGames: GameRecord[] = [];
        const staleGameIds: string[] = [];

        for (const key of result.keys) {
            // Extract gameId from key name (key.name format: "gc_game:gameId")
            const gameId = key.name.startsWith(GAME_KEY_PREFIX) ? key.name.substring(GAME_KEY_PREFIX.length) : key.name;

            // Use loadGame to get the most up-to-date version (checks DO first, then KV)
            const game = await this.loadGame(gameId);
            if (game && game.status === 'PENDING' && game.pendingConfiguration?.playerSlots) {
                // Check if game is stale
                if (this.isGameStale(game.createdAt, staleThreshold)) {
                    logger.debug(`Game ${game.gameId} is stale (created ${now - game.createdAt}ms ago)`);
                    staleGameIds.push(game.gameId);
                    continue;
                }

                // Verify game has open slots that are actually available
                if (this.hasOpenSlots(game)) {
                    openGames.push(game);
                } else {
                    logger.debug(`Game ${game.gameId} does not have available open slots`);
                }
            }
        }

        // Delete stale games found during full scan
        await deleteStaleGames(staleGameIds, this);

        // Cache the results for next time
        await saveOpenGamesCache(openGames, this.storage);

        return openGames;
    }

    /**
     * Get list of open games (PENDING status with open slots)
     * Uses cached list to reduce KV reads
     * Automatically removes stale games (not joined within STALE_GAME_TIMEOUT_MS)
     */
    async getOpenGames(): Promise<GameRecord[]> {
        const now = Date.now();
        const staleThreshold = now - GALACTIC_CONSTANTS.STALE_GAME_TIMEOUT_MS;

        // Try to get from cache first
        const cachedGames = await this.getOpenGamesFromCache(staleThreshold);
        if (cachedGames !== null) {
            return cachedGames;
        }

        // Fallback to full scan
        return await this.getOpenGamesFromFullScan(staleThreshold);
    }

    /**
     * Get list of active games
     * Uses cached list to reduce KV list operations
     */
    async getActiveGames(): Promise<GameRecord[]> {
        try {
            const cachedList = await getActiveGamesCache(this.storage);

            if (cachedList && cachedList.gameIds.length > 0) {
                return await this.getActiveGamesFromCache(cachedList.gameIds);
            }

            // Cache miss - fall back to full scan
            logger.info('Active games cache miss - performing full KV scan');
            return await this.getActiveGamesFromFullScan();
        } catch (error) {
            logger.warn('Error reading cached active games list, falling back to full scan:', error);
            return await this.getActiveGamesFromFullScan();
        }
    }

    /**
     * Get active games from cached IDs, validating and cleaning up stale entries
     */
    private async getActiveGamesFromCache(cachedGameIds: string[]): Promise<GameRecord[]> {
        const games: GameRecord[] = [];

        for (const gameId of cachedGameIds) {
            const game = await this.loadGame(gameId);
            if (game && game.status === 'ACTIVE') {
                games.push(game);
            } else if (game && game.status !== 'ACTIVE') {
                // Cache is stale - game is no longer active, remove it
                logger.debug(`Removing ${gameId} from active cache (status: ${game.status})`);
                await removeFromActiveGamesCache(gameId, this.storage);
            }
        }

        return games;
    }

    /**
     * Get active games from full scan (fallback when cache is missing)
     */
    private async getActiveGamesFromFullScan(): Promise<GameRecord[]> {
        const result = await this.storage.list(GAME_KEY_PREFIX);
        const activeGames: GameRecord[] = [];
        const activeGameIds: string[] = [];

        for (const key of result.keys) {
            const game = await this.storage.get<GameRecord>(key.name);
            if (game && game.status === 'ACTIVE') {
                activeGames.push(game);
                activeGameIds.push(game.gameId);
            }
        }

        // Rebuild cache for next time
        await saveActiveGamesCache(activeGameIds, this.storage);

        return activeGames;
    }

    /**
     * Update game status
     */
    async updateGameStatus(gameId: string, status: 'PENDING' | 'ACTIVE' | 'COMPLETED'): Promise<void> {
        const game = await this.loadGame(gameId);
        if (game) {
            game.status = status;
            await this.saveGame(game);
        }
    }

    async addPlayerToGameFromRecord(game: GameRecord, player: Player, slotIndex: number): Promise<boolean> {
        return await addPlayerToGameOp(game, player, slotIndex, (g, expected) => this.saveGame(g, expected));
    }

    /**
     * Add a player to a pending game
     */
    async addPlayerToGame(gameId: string, player: Player, slotIndex: number): Promise<boolean> {
        const game = await this.loadGame(gameId);

        if (!game) {
            logger.warn(`Cannot add player to game ${gameId}: game not found`);
            return false;
        }

        return await this.addPlayerToGameFromRecord(game, player, slotIndex);
    }

    /**
     * Remove a player from a pending game
     */
    async removePlayerFromGame(gameId: string, slotIndex: number): Promise<boolean> {
        const game = await this.loadGame(gameId);

        if (!game) {
            return false;
        }

        return await removePlayerFromGameOp(game, slotIndex, g => this.saveGame(g));
    }

    /**
     * Check if all slots are filled and game can start
     */
    async canGameStart(gameId: string): Promise<boolean> {
        const game = await this.loadGame(gameId);

        if (!game) {
            return false;
        }

        return canGameStartOp(game);
    }
}

/**
 * Error thrown when a save operation fails due to a version conflict
 */
export class VersionConflictError extends FrameworkVersionConflictError {
    constructor(
        public gameId: string,
        expectedVersion: number,
        actualVersion: number,
        message: string
    ) {
        super(expectedVersion, actualVersion, message);
    }

    get expectedVersion(): number {
        return this.expectedLastUpdateAt;
    }

    get actualVersion(): number {
        return this.actualLastUpdateAt;
    }
}
