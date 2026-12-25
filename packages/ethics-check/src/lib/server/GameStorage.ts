import { KVStorage } from './KVStorage';
import type { GameRecord, OpenGameInfo, OpenGamesList } from '#lib/game/types.js';
import {
    assertPendingVersionUnchanged,
    RemoteVersionConflictError,
    VersionConflictError as FrameworkVersionConflictError,
    createRoomCodeRegistry,
    withRoomCode,
    createWorkerGameRecordStore,
    persistPendingLobbyRecord,
    mergeNamedSeatKvAndRemote,
    logger,
    type WorkerGameRecordStore
} from 'multiplayer-framework/shared';
// FrameworkVersionConflictError is re-exported from shared pending helpers.
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
import { GameStatsService } from './storage/GameStatsService';
import { recordGameStatsAfterSave } from './storage/gameStatsAfterSave';
import { isEthicsCheckGameRecord } from '#lib/game/guards.js';
import { advancePhases } from '#lib/core/reducer.js';
import { WebSocketNotifications } from './WebSocketNotifier';

const OPEN_GAMES_KEY = 'echeck_open_games';
const OPEN_GAME_MAX_AGE_MS = 20 * 60 * 1000;
const GAME_KEY_PREFIX = 'echeck_game:';

export class VersionConflictError extends FrameworkVersionConflictError {
    readonly gameId: string;

    constructor(gameId: string, expectedLastUpdateAt: number, actualLastUpdateAt: number, message: string) {
        super(expectedLastUpdateAt, actualLastUpdateAt, message);
        this.gameId = gameId;
    }
}

export const roomCodes = createRoomCodeRegistry(WEBSOCKET_CONFIG, 'ethics-check', import.meta.env.DEV);

export class GameStorage {
    private kv: KVStorage;
    private remote: WorkerGameRecordStore<GameRecord>;
    private platform: App.Platform;

    constructor(platform: App.Platform) {
        this.platform = platform;
        this.kv = new KVStorage(platform);
        this.remote = createWorkerGameRecordStore<GameRecord>({
            websocketConfig: WEBSOCKET_CONFIG,
            useLocal: () => !!(import.meta.env.DEV ?? false)
        });
    }

    static create(platform: App.Platform): GameStorage {
        return new GameStorage(platform);
    }

    async loadLobbyGame(gameId: string): Promise<GameRecord | null> {
        return this.loadGame(gameId);
    }

    private async getKvGame(gameId: string): Promise<GameRecord | null> {
        const game = await this.kv.get<GameRecord>(`${GAME_KEY_PREFIX}${gameId}`);
        if (!game || !isEthicsCheckGameRecord(game, gameId)) return null;
        return game;
    }

    async loadGame(gameId: string): Promise<GameRecord | null> {
        const kvGame = await this.getKvGame(gameId);
        let remoteGame: GameRecord | null = null;
        try {
            remoteGame = await this.remote.loadGame(gameId);
            if (remoteGame && !isEthicsCheckGameRecord(remoteGame, gameId)) remoteGame = null;
        } catch {
            /* fall through */
        }
        const merged = mergeNamedSeatKvAndRemote(kvGame, remoteGame);
        if (!merged) return null;
        if (merged.status === 'ACTIVE') {
            return this.syncActivePhases(merged);
        }
        return merged;
    }

    private async syncActivePhases(game: GameRecord): Promise<GameRecord> {
        const gameId = game.gameId;
        for (let attempt = 0; attempt < 2; attempt++) {
            const now = Date.now();
            const prev = game.lastUpdateAt;
            if (!advancePhases(game, now)) {
                return game;
            }
            try {
                await this.saveGame(game, prev);
                WebSocketNotifications.gameUpdate(game).catch(() => {});
                return game;
            } catch (e) {
                if (e instanceof FrameworkVersionConflictError || e instanceof RemoteVersionConflictError) {
                    const fresh = await this.fetchRaw(gameId);
                    if (fresh) {
                        game = fresh;
                        continue;
                    }
                }
                logger.warn(`[GameStorage] phase advance save failed for ${gameId}:`, e);
                const fresh = await this.fetchRaw(gameId);
                return fresh ?? game;
            }
        }
        return (await this.fetchRaw(gameId)) ?? game;
    }

    private async fetchRaw(gameId: string): Promise<GameRecord | null> {
        const kvGame = await this.getKvGame(gameId);
        let remoteGame: GameRecord | null = null;
        try {
            remoteGame = await this.remote.loadGame(gameId);
            if (remoteGame && !isEthicsCheckGameRecord(remoteGame, gameId)) remoteGame = null;
        } catch {
            /* ignore */
        }
        return mergeNamedSeatKvAndRemote(kvGame, remoteGame);
    }

    async saveGame(game: GameRecord, expectedLastUpdateAt?: number): Promise<void> {
        return withRoomCode(roomCodes, game, () => this.persistGame(game, expectedLastUpdateAt));
    }

    private async persistGame(game: GameRecord, expectedLastUpdateAt?: number): Promise<void> {
        const previous = await this.fetchRaw(game.gameId);
        const current = expectedLastUpdateAt !== undefined ? previous : null;
        if (expectedLastUpdateAt !== undefined) {
            assertPendingVersionUnchanged(expectedLastUpdateAt, current);
        }

        const key = `${GAME_KEY_PREFIX}${game.gameId}`;

        if (game.status === 'PENDING') {
            await persistPendingLobbyRecord({
                game,
                expectedLastUpdateAt,
                putKv: g => this.kv.put(key, g),
                remote: this.remote,
                bestEffortRemote: true
            });
            await this.addToOpenGamesList(game);
            return;
        }

        if (game.status === 'ACTIVE') {
            try {
                const saved = await this.remote.saveGame(game.gameId, game, expectedLastUpdateAt);
                if (typeof saved.lastUpdateAt === 'number') {
                    game.lastUpdateAt = saved.lastUpdateAt;
                }
            } catch (error) {
                if (error instanceof RemoteVersionConflictError) throw error;
            }
            await this.kv.put(key, game);
            await this.removeFromOpenGamesList(game.gameId);
            await recordGameStatsAfterSave(this.platform, game, previous?.status);
            return;
        }

        await this.kv.put(key, game);
        try {
            await this.remote.deleteGame(game.gameId);
        } catch {
            /* ignore */
        }
        await this.removeFromOpenGamesList(game.gameId);
        await recordGameStatsAfterSave(this.platform, game, previous?.status);
    }

    async getOpenGames(): Promise<OpenGameInfo[]> {
        const list = await this.kv.get<OpenGamesList>(OPEN_GAMES_KEY);
        if (!list) return [];
        const now = Date.now();
        const recent: OpenGameInfo[] = [];
        const toPrune: string[] = [];
        for (const g of list.games) {
            if (now - g.createdAt <= OPEN_GAME_MAX_AGE_MS) recent.push(g);
            else toPrune.push(g.gameId);
        }
        for (const gameId of toPrune) {
            await this.deleteGame(gameId);
        }
        return recent;
    }

    async deleteGame(gameId: string): Promise<void> {
        const game = await this.fetchRaw(gameId);
        await this.removeFromOpenGamesList(gameId);
        // PENDING lobby prune / last-seat leave are not Abandoned; only ACTIVE in-progress games are.
        if (game?.status === 'ACTIVE') {
            await GameStatsService.create(this.platform).recordGameAbandoned(gameId);
        }
        await this.kv.delete(`${GAME_KEY_PREFIX}${gameId}`);
        try {
            await this.remote.deleteGame(gameId);
        } catch {
            /* ignore */
        }
        await roomCodes.release(gameId);
    }

    private async addToOpenGamesList(game: GameRecord): Promise<void> {
        if (game.status !== 'PENDING') return;
        const current = (await this.kv.get<OpenGamesList>(OPEN_GAMES_KEY)) || {
            games: [],
            lastUpdated: Date.now()
        };
        const players = Array.isArray(game.players) ? game.players : [];
        const info: OpenGameInfo = {
            gameId: game.gameId,
            roomCode: game.roomCode,
            hostSlotIndex: game.hostSlotIndex,
            status: game.status,
            createdAt: game.createdAt,
            playerCount: players.filter(p => p.name).length,
            maxPlayers: game.maxPlayers ?? players.length,
            players,
            ratingFilter: game.ethicsState?.ratingFilter,
            ratingCap: game.ethicsState?.ratingCap
        };
        const idx = current.games.findIndex(g => g.gameId === game.gameId);
        if (idx >= 0) current.games[idx] = info;
        else current.games.push(info);
        current.lastUpdated = Date.now();
        await this.kv.put(OPEN_GAMES_KEY, current);
    }

    private async removeFromOpenGamesList(gameId: string): Promise<void> {
        const current = await this.kv.get<OpenGamesList>(OPEN_GAMES_KEY);
        if (!current || !Array.isArray(current.games)) return;
        current.games = current.games.filter(g => g.gameId !== gameId);
        current.lastUpdated = Date.now();
        await this.kv.put(OPEN_GAMES_KEY, current);
    }
}
