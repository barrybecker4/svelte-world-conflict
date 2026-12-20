import { createRoomCodeRegistry, logger, withRoomCode } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
import { KVStorage } from './KVStorage';
import { WebSocketWorkerGameRecordStore } from './WebSocketWorkerGameRecordStore';
import type { GameRecord, OpenGameInfo } from '#lib/roomTypes.js';
import { isGameExpired } from '@dnd/game-core/game/retention';
import { isDndGameRecord } from '@dnd/game-core/game/guards';
import { normalizeGameRecord } from '@dnd/game-core/game/normalizeGameRecord';
import { bumpLastUpdateAt } from '@dnd/game-core/game/gameVersion';
import { deleteGameRecord } from './gameDelete';
import { fetchGameRecord } from './gameRecordFetcher';
import { pruneExpiredGames, type PruneExpiredGamesResult } from './gameRetention';
import { saveActive, saveCompleted, savePendingOrPaused } from './gameSaveHandlers';
import { GAME_PREFIX } from './gameStorageConstants';
import { VersionConflictError } from './gameStorageErrors';
import { recordStatsAfterSave } from './gameStatsAfterSave';
import { OpenGamesIndex } from './openGamesIndex';

export { GAME_PREFIX, VersionConflictError };
export type { PruneExpiredGamesResult };

let useLocalMultiplayerWorker = !!(import.meta.env.DEV ?? false);

function bindMultiplayerWorkerTarget(platform: App.Platform): void {
    const bound = platform.env?.MULTIPLAYER_WORKER_URL?.trim();
    if (!bound) return;
    try {
        const host = new URL(bound).hostname;
        useLocalMultiplayerWorker = host === 'localhost' || host === '127.0.0.1';
    } catch {
        /* keep the previous local/production choice */
    }
}

export const roomCodes = createRoomCodeRegistry(
    WEBSOCKET_CONFIG,
    'depths-and-dragons',
    () => useLocalMultiplayerWorker
);

export class GameStorage {
    private readonly platform: App.Platform;
    private readonly kv: KVStorage;
    private readonly remote: WebSocketWorkerGameRecordStore;
    private readonly openGames: OpenGamesIndex;

    constructor(platform: App.Platform) {
        this.platform = platform;
        bindMultiplayerWorkerTarget(platform);
        this.kv = new KVStorage(platform);
        this.remote = new WebSocketWorkerGameRecordStore(platform);
        this.openGames = new OpenGamesIndex(this.kv);
    }

    static create(platform: App.Platform): GameStorage {
        return new GameStorage(platform);
    }

    private fetchGame(gameId: string): Promise<GameRecord | null> {
        return fetchGameRecord(gameId, this.kv, this.remote);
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

    loadGame(gameId: string): Promise<GameRecord | null> {
        return this.getGame(gameId);
    }

    async saveGameWithRetry(gameId: string, mutate: (game: GameRecord) => void, maxAttempts = 5): Promise<GameRecord> {
        for (let attempt = 0; attempt < maxAttempts; attempt++) {
            const game = await this.getGame(gameId);
            if (!game) throw new Error(`Game not found: ${gameId}`);
            mutate(game);
            try {
                await this.saveGame(game, bumpLastUpdateAt(game));
                return game;
            } catch (error) {
                if (!(error instanceof VersionConflictError) || attempt === maxAttempts - 1) {
                    throw error;
                }
            }
        }
        throw new Error(`saveGameWithRetry exhausted attempts for ${gameId}`);
    }

    async saveGame(game: GameRecord, expectedLastUpdateAt?: number): Promise<void> {
        return withRoomCode(roomCodes, game, () => this.persistGame(game, expectedLastUpdateAt));
    }

    private async persistGame(game: GameRecord, expectedLastUpdateAt?: number): Promise<void> {
        const existing = await this.fetchGame(game.gameId);
        const statusBefore = existing?.status;

        if (game.status === 'PENDING' || game.status === 'PAUSED') {
            await savePendingOrPaused(game, this.kv, this.remote, this.openGames, expectedLastUpdateAt);
        } else if (game.status === 'COMPLETED') {
            await saveCompleted(game, this.kv, this.remote, this.openGames, this.platform);
        } else {
            await saveActive(game, this.kv, this.remote, this.openGames, expectedLastUpdateAt);
        }

        await recordStatsAfterSave(this.platform, game, statusBefore);
    }

    async deleteGame(gameId: string, existing?: GameRecord): Promise<boolean> {
        const deleted = await deleteGameRecord(
            gameId,
            this.platform,
            this.kv,
            this.remote,
            this.openGames,
            existing,
            id => this.fetchGame(id)
        );
        if (deleted) await roomCodes.release(gameId);
        return deleted;
    }

    async pruneExpiredGames(options?: { dryRun?: boolean }): Promise<PruneExpiredGamesResult> {
        return pruneExpiredGames(
            this.kv,
            (gameId, game) => this.deleteGame(gameId, game),
            () => this.openGames.pruneStaleEntries(),
            options
        );
    }

    async getOpenGames(): Promise<OpenGameInfo[]> {
        void this.pruneExpiredGames().catch(error => {
            logger.error('[GameStorage] background prune failed:', error);
        });
        return this.openGames.readOpenGames();
    }
}
