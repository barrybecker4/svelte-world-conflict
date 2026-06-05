import { logger } from 'multiplayer-framework/shared';
import { KVStorage } from './KVStorage';
import { WebSocketWorkerGameRecordStore } from './WebSocketWorkerGameRecordStore';
import { SessionWorkerCleanup } from './SessionWorkerCleanup';
import { GameStatsService } from './GameStatsService';
import type { GameRecord, GameStatus, OpenGameInfo, OpenGamesList } from '@dnd/game-core/types';
import { ABANDONED_RETENTION_MS } from '@dnd/game-core/game/retention';
import { isGameExpired, retentionReason } from '@dnd/game-core/game/retention';
import { isDndGameRecord } from '@dnd/game-core/game/guards';
import { normalizeGameRecord } from '@dnd/game-core/game/normalizeGameRecord';
import { getScenarioById } from '@dnd/game-core/scenario/scenarios';
import { bumpLastUpdateAt } from '@dnd/game-core/game/gameVersion';
import { isConnectionError } from '../networkUtils';
import { isKvFallbackAllowed, isLocalNodeDev } from '../runtimeUtils';

const OPEN_GAMES_KEY = 'dnd_open_games';
export const GAME_PREFIX = 'dnd_game:';

export interface PruneExpiredGamesResult {
    scanned: number;
    deleted: number;
    errors: number;
    deletedGameIds: string[];
    errorDetails: string[];
}

export class VersionConflictError extends Error {
    constructor(
        readonly gameId: string,
        message: string
    ) {
        super(message);
        this.name = 'VersionConflictError';
    }
}

function gameIdFromKvKey(key: string): string | null {
    if (!key.startsWith(GAME_PREFIX)) return null;
    const id = key.slice(GAME_PREFIX.length);
    return id.length > 0 ? id : null;
}

export class GameStorage {
    private platform: App.Platform;
    private kv: KVStorage;
    private remote: WebSocketWorkerGameRecordStore;

    constructor(platform: App.Platform) {
        this.platform = platform;
        this.kv = new KVStorage(platform);
        this.remote = new WebSocketWorkerGameRecordStore();
    }

    static create(platform: App.Platform): GameStorage {
        return new GameStorage(platform);
    }

    private async fetchGame(gameId: string): Promise<GameRecord | null> {
        let remote: GameRecord | null = null;
        try {
            remote = await this.remote.loadGame(gameId);
        } catch (error) {
            logger.warn(`[GameStorage] remote load failed for ${gameId}:`, error);
        }
        const kv = await this.kv.get<GameRecord>(`${GAME_PREFIX}${gameId}`);
        if (remote && kv) {
            const remoteAt = remote.lastUpdateAt ?? 0;
            const kvAt = kv.lastUpdateAt ?? 0;
            return remoteAt >= kvAt ? remote : kv;
        }
        return remote ?? kv;
    }

    async getGame(gameId: string): Promise<GameRecord | null> {
        const game = await this.fetchGame(gameId);
        if (!game) return null;
        if (!isDndGameRecord(game)) return null;
        const normalized = normalizeGameRecord(game);
        if (isGameExpired(normalized)) {
            await this.deleteGame(gameId, normalized);
            return null;
        }
        return normalized;
    }

    /**
     * Load, mutate, and save with optimistic locking; retries on version conflict.
     */
    async saveGameWithRetry(
        gameId: string,
        mutate: (game: GameRecord) => void,
        maxAttempts = 5
    ): Promise<GameRecord> {
        let lastError: unknown;
        for (let attempt = 0; attempt < maxAttempts; attempt++) {
            const game = await this.getGame(gameId);
            if (!game) {
                throw new Error(`Game not found: ${gameId}`);
            }
            mutate(game);
            try {
                await this.saveGame(game, bumpLastUpdateAt(game));
                return game;
            } catch (error) {
                lastError = error;
                if (!(error instanceof VersionConflictError) || attempt === maxAttempts - 1) {
                    throw error;
                }
            }
        }
        throw lastError;
    }

    async saveGame(game: GameRecord, expectedLastUpdateAt?: number): Promise<void> {
        const key = `${GAME_PREFIX}${game.gameId}`;
        const existing = await this.fetchGame(game.gameId);
        const statusBefore = existing?.status;

        if (game.status === 'PENDING' || game.status === 'PAUSED') {
            await this.kv.put(key, game);
            await this.syncOpenGamesList(game);
            if (game.status === 'PAUSED') {
                try {
                    await this.remote.saveGame(game.gameId, game, expectedLastUpdateAt);
                } catch {
                    /* ok */
                }
            }
            await this.recordStatsAfterSave(game, statusBefore);
            return;
        }

        if (game.status === 'COMPLETED') {
            try {
                await this.remote.deleteGame(game.gameId);
            } catch {
                /* ignore */
            }
            await this.kv.delete(key);
            await this.removeFromOpenGamesList(game.gameId);
            void SessionWorkerCleanup.deleteGameArtifacts(game.gameId, this.platform);
            await this.recordStatsAfterSave(game, statusBefore);
            return;
        }

        // Persist to shared state before KV so a version conflict does not leave KV ahead of remote.
        try {
            await this.remote.saveGame(game.gameId, game, expectedLastUpdateAt);
        } catch (error) {
            if (error instanceof Error && error.name === 'RemoteVersionConflict') {
                throw new VersionConflictError(game.gameId, 'Game was modified. Please retry.');
            }
            const allowFallback = isKvFallbackAllowed() || (isLocalNodeDev() && isConnectionError(error));
            if (!allowFallback) throw error;
            if (isConnectionError(error)) {
                logger.debug(
                    `[GameStorage] worker unreachable for ${game.gameId}; game is in DND_KV. ` +
                        'Start npm run dev:websocket for shared-state sync.'
                );
            } else {
                logger.warn(`[GameStorage] remote save failed for ${game.gameId}; game is in DND_KV:`, error);
            }
        }
        await this.kv.put(key, game);
        await this.syncOpenGamesList(game);
        await this.recordStatsAfterSave(game, statusBefore);
    }

    /**
     * Remove game from KV, shared state DO, open-games list, and session-worker R2/KV.
     */
    async deleteGame(gameId: string, existing?: GameRecord): Promise<boolean> {
        const game = existing ?? (await this.fetchGame(gameId));
        if (game && isDndGameRecord(game)) {
            const normalized = normalizeGameRecord(game);
            if (normalized.status === 'ACTIVE' && isGameExpired(normalized)) {
                try {
                    await GameStatsService.create(this.platform).recordGameAbandoned(normalized);
                } catch (error) {
                    logger.warn(`[GameStorage] Failed to record abandoned stats for ${gameId}:`, error);
                }
            }
        }

        await this.kv.delete(`${GAME_PREFIX}${gameId}`);
        try {
            await this.remote.deleteGame(gameId);
        } catch (error) {
            logger.warn(`[GameStorage] DO delete failed for ${gameId}:`, error);
        }
        await this.removeFromOpenGamesList(gameId);
        await SessionWorkerCleanup.deleteGameArtifacts(gameId, this.platform);
        const reason =
            game && isDndGameRecord(game) ? retentionReason(normalizeGameRecord(game)) : 'missing';
        logger.info(`[GameStorage] deleted game ${gameId}`, { reason });
        return true;
    }

    async pruneExpiredGames(options?: { dryRun?: boolean }): Promise<PruneExpiredGamesResult> {
        const dryRun = options?.dryRun === true;
        const result: PruneExpiredGamesResult = {
            scanned: 0,
            deleted: 0,
            errors: 0,
            deletedGameIds: [],
            errorDetails: []
        };

        const keys = await this.kv.listAllKeys(GAME_PREFIX);
        result.scanned = keys.length;

        for (const key of keys) {
            const gameId = gameIdFromKvKey(key);
            if (!gameId) continue;

            try {
                const raw = await this.kv.get<GameRecord>(key);
                if (!raw || !isDndGameRecord(raw)) continue;
                const game = normalizeGameRecord(raw);
                if (!isGameExpired(game)) continue;

                if (dryRun) {
                    result.deletedGameIds.push(gameId);
                    result.deleted++;
                    continue;
                }

                await this.deleteGame(gameId, game);
                result.deletedGameIds.push(gameId);
                result.deleted++;
            } catch (error) {
                const msg = `Failed to prune ${gameId ?? key}: ${error}`;
                logger.error(msg);
                result.errors++;
                result.errorDetails.push(msg);
            }
        }

        if (!dryRun) {
            await this.pruneStaleOpenGamesListEntries();
        }

        return result;
    }

    /** Drop open-list rows whose game record is gone or past lobby retention. */
    private async pruneStaleOpenGamesListEntries(): Promise<void> {
        const current = await this.kv.get<OpenGamesList>(OPEN_GAMES_KEY);
        if (!current) return;
        const now = Date.now();
        const kept: OpenGameInfo[] = [];
        for (const info of current.games) {
            if (now - info.createdAt > ABANDONED_RETENTION_MS) continue;
            const record = await this.kv.get<GameRecord>(`${GAME_PREFIX}${info.gameId}`);
            if (!record) continue;
            kept.push(info);
        }
        if (kept.length === current.games.length) return;
        current.games = kept;
        current.lastUpdated = Date.now();
        await this.kv.put(OPEN_GAMES_KEY, current);
    }

    private async recordStatsAfterSave(game: GameRecord, statusBefore?: GameStatus): Promise<void> {
        try {
            const stats = GameStatsService.create(this.platform);
            if (statusBefore !== 'ACTIVE' && game.status === 'ACTIVE') {
                await stats.recordGameSession(game);
            }
            if (statusBefore !== 'COMPLETED' && game.status === 'COMPLETED') {
                await stats.recordGameCompleted(game);
            }
            if (statusBefore === 'ACTIVE' && game.status === 'PAUSED') {
                await stats.recordGameAbandoned(game);
            }
        } catch (error) {
            logger.warn(`[GameStorage] Failed to record stats for ${game.gameId}:`, error);
        }
    }

    async getOpenGames(): Promise<OpenGameInfo[]> {
        await this.pruneExpiredGames();
        const list = await this.kv.get<OpenGamesList>(OPEN_GAMES_KEY);
        if (!list) return [];
        const now = Date.now();
        return list.games
            .filter((g) => now - g.createdAt <= ABANDONED_RETENTION_MS)
            .sort((a, b) => b.createdAt - a.createdAt);
    }

    private async syncOpenGamesList(game: GameRecord): Promise<void> {
        if (game.status === 'PENDING' || game.status === 'PAUSED') {
            await this.addToOpenGamesList(game);
        } else {
            await this.removeFromOpenGamesList(game.gameId);
        }
    }

    private async addToOpenGamesList(game: GameRecord): Promise<void> {
        const scenario = getScenarioById(game.dnd.scenarioId);
        const current = (await this.kv.get<OpenGamesList>(OPEN_GAMES_KEY)) || {
            games: [],
            lastUpdated: Date.now()
        };
        const info: OpenGameInfo = {
            gameId: game.gameId,
            status: game.status,
            createdAt: game.createdAt,
            playerCount: game.players.filter((p) => p.name).length,
            maxPlayers: game.maxPlayers,
            scenarioTitle: scenario?.title,
            difficulty: game.dnd.difficulty,
            players: game.players
        };
        const idx = current.games.findIndex((g) => g.gameId === game.gameId);
        if (idx >= 0) current.games[idx] = info;
        else current.games.push(info);
        current.lastUpdated = Date.now();
        await this.kv.put(OPEN_GAMES_KEY, current);
    }

    private async removeFromOpenGamesList(gameId: string): Promise<void> {
        const current = await this.kv.get<OpenGamesList>(OPEN_GAMES_KEY);
        if (!current) return;
        current.games = current.games.filter((g) => g.gameId !== gameId);
        current.lastUpdated = Date.now();
        await this.kv.put(OPEN_GAMES_KEY, current);
    }
}
