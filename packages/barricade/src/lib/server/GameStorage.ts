import { KVStorage } from './KVStorage';
import { GameStatsService } from './storage/GameStatsService';
import type { GameRecord, OpenGameInfo } from '#lib/game/types.js';
import { applyTurnTimeoutIfDue } from '#lib/game/turnTimer.js';
import { readOpenGames, removeOpenGame, upsertOpenGame } from './openGamesList';
import { WebSocketNotifications } from './WebSocketNotifier';
import {
    assertPendingVersionUnchanged,
    RemoteVersionConflictError,
    createRoomCodeRegistry,
    withRoomCode,
    createWorkerGameRecordStore,
    logger,
    mergeNamedSeatKvAndRemote,
    persistPendingLobbyRecord,
    VersionConflictError,
    type WorkerGameRecordStore
} from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';

const GAME_KEY_PREFIX = 'bar_game:';

export const roomCodes = createRoomCodeRegistry(WEBSOCKET_CONFIG, 'barricade', import.meta.env.DEV);

export class GameStorage {
    private kv: KVStorage;
    private platform: App.Platform | null = null;
    private remote: WorkerGameRecordStore<GameRecord>;

    constructor(kv: KVStorage, platform?: App.Platform) {
        this.kv = kv;
        this.platform = platform ?? null;
        this.remote = createWorkerGameRecordStore<GameRecord>({
            websocketConfig: WEBSOCKET_CONFIG,
            useLocal: () => !!(import.meta.env.DEV ?? false)
        });
    }

    static create(platform: App.Platform): GameStorage {
        return new GameStorage(new KVStorage(platform), platform);
    }

    private getStatsService(): GameStatsService | null {
        if (!this.platform) return null;
        return GameStatsService.create(this.platform);
    }

    async loadLobbyGame(gameId: string): Promise<GameRecord | null> {
        return this.loadGame(gameId);
    }

    private async getKvGame(gameId: string): Promise<GameRecord | null> {
        const game = await this.kv.get<GameRecord>(`${GAME_KEY_PREFIX}${gameId}`);
        if (game && game.lastUpdateAt == null) {
            game.lastUpdateAt = game.lastMoveAt ?? game.createdAt;
        }
        return game;
    }

    /** Merge KV + remote without applying turn-timeout side effects. */
    private async fetchMergedGame(gameId: string): Promise<GameRecord | null> {
        const kvGame = await this.getKvGame(gameId);
        let remoteGame: GameRecord | null = null;
        try {
            remoteGame = await this.remote.loadGame(gameId);
        } catch {
            /* fall through */
        }
        return mergeNamedSeatKvAndRemote(kvGame, remoteGame);
    }

    /**
     * Raw load for OCC mutations. Does not apply turn timeouts — those run inside
     * applyBarricadeAction / getGame so mutate does not see a pre-completed game.
     */
    async loadGame(gameId: string): Promise<GameRecord | null> {
        return this.fetchMergedGame(gameId);
    }

    /** Public read path: apply due turn timeouts so polling clients resolve stalls. */
    async getGame(gameId: string): Promise<GameRecord | null> {
        const game = await this.fetchMergedGame(gameId);
        if (!game) return null;
        if (game.status === 'ACTIVE') {
            return this.syncActiveTurnTimer(game);
        }
        return game;
    }

    private async syncActiveTurnTimer(game: GameRecord): Promise<GameRecord> {
        const gameId = game.gameId;
        for (let attempt = 0; attempt < 2; attempt++) {
            const now = Date.now();
            const prev = game.lastUpdateAt;
            const prevEndsAt = game.turnEndsAt;
            const timedOut = applyTurnTimeoutIfDue(game, now);
            // applyTurnTimeoutIfDue may only arm a missing deadline (legacy games).
            const armedMissing = !timedOut && prevEndsAt == null && game.turnEndsAt != null;
            if (!timedOut && !armedMissing) return game;
            try {
                await this.saveGame(game, prev);
                WebSocketNotifications.gameUpdate(game).catch(() => {});
                return game;
            } catch (e) {
                if (e instanceof VersionConflictError) {
                    const fresh = await this.fetchMergedGame(gameId);
                    if (fresh) {
                        game = fresh;
                        if (game.status !== 'ACTIVE') return game;
                        continue;
                    }
                }
                logger.warn(`[GameStorage] auto-save after turn timeout failed for ${gameId}:`, e);
                const fresh = await this.fetchMergedGame(gameId);
                return fresh ?? game;
            }
        }
        const fresh = await this.fetchMergedGame(gameId);
        return fresh ?? game;
    }

    async saveGame(game: GameRecord, expectedLastUpdateAt?: number): Promise<void> {
        return withRoomCode(roomCodes, game, () => this.persistGame(game, expectedLastUpdateAt));
    }

    private async persistGame(game: GameRecord, expectedLastUpdateAt?: number): Promise<void> {
        if (expectedLastUpdateAt !== undefined) {
            const current = await this.fetchMergedGame(game.gameId);
            assertPendingVersionUnchanged(expectedLastUpdateAt, current);
        }

        const previous = await this.getKvGame(game.gameId);
        const statusChanged = !previous || previous.status !== game.status;
        const key = `${GAME_KEY_PREFIX}${game.gameId}`;

        if (game.status === 'PENDING') {
            await persistPendingLobbyRecord({
                game,
                expectedLastUpdateAt,
                putKv: g => this.kv.put(key, g),
                remote: this.remote,
                bestEffortRemote: true
            });
            await upsertOpenGame(this.kv, game);
            return;
        }

        if (game.status === 'ACTIVE') {
            try {
                const saved = await this.remote.saveGame(game.gameId, game, expectedLastUpdateAt);
                if (typeof saved.lastUpdateAt === 'number') {
                    game.lastUpdateAt = saved.lastUpdateAt;
                }
            } catch (error) {
                if (previous?.status === 'PENDING' && error instanceof RemoteVersionConflictError) throw error;
                logger.warn(`[GameStorage] ACTIVE remote save failed for ${game.gameId}:`, error);
            }
            await this.kv.put(key, game);
            if (statusChanged) await removeOpenGame(this.kv, game.gameId);
            return;
        }

        await this.kv.put(key, game);
        try {
            await this.remote.deleteGame(game.gameId);
        } catch {
            /* ignore */
        }
        if (statusChanged) await removeOpenGame(this.kv, game.gameId);
        if (statusChanged && game.status === 'COMPLETED') {
            const statsService = this.getStatsService();
            if (statsService) await statsService.recordGameCompleted();
        }
    }

    async getOpenGames(): Promise<OpenGameInfo[]> {
        const { recent, staleIds } = await readOpenGames(this.kv);
        for (const gameId of staleIds) await this.pruneStaleGame(gameId);
        return recent;
    }

    async deleteGame(gameId: string): Promise<void> {
        await this.pruneStaleGame(gameId);
    }

    private async pruneStaleGame(gameId: string): Promise<void> {
        const game = await this.fetchMergedGame(gameId);
        await removeOpenGame(this.kv, gameId);
        if (game && game.status !== 'COMPLETED') {
            const statsService = this.getStatsService();
            if (statsService) await statsService.recordGameAbandoned(gameId);
        }
        await this.kv.delete(`${GAME_KEY_PREFIX}${gameId}`);
        try {
            await this.remote.deleteGame(gameId);
        } catch {
            /* ignore */
        }
        await roomCodes.release(gameId);
    }
}
