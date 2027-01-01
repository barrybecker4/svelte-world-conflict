import {
    logger,
    assertPendingVersionUnchanged,
    VersionConflictError as FrameworkVersionConflictError,
    withPendingGameSaveLock,
    createRoomCodeRegistry,
    withRoomCode,
    createWorkerGameRecordStore,
    createNamedSeatHybridGameLoader,
    persistPendingLobbyRecord,
    type WorkerGameRecordStore,
    type NamedSeatHybridGameLoader
} from 'multiplayer-framework/shared';
import { KVStorage } from './KVStorage';
import { GameStatsService } from './storage/GameStatsService';
import type { GameRecord, OpenGameInfo, OpenGamesList } from '#lib/game/types.js';
import { COMPLETED_RETENTION_MS, STALE_GAME_TIMEOUT_MS } from '#lib/game/constants.js';
import { isFermiGameRecord } from '#lib/game/guards.js';
import { advanceFermiPhases } from '#lib/game/phases.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';

const OPEN_GAMES_KEY = 'fermi_open_games';
const GAME_PREFIX = 'fermi_game:';

export class VersionConflictError extends FrameworkVersionConflictError {
    readonly gameId: string;

    constructor(gameId: string, expectedLastUpdateAt: number, actualLastUpdateAt: number, message: string) {
        super(expectedLastUpdateAt, actualLastUpdateAt, message);
        this.gameId = gameId;
    }
}

export const roomCodes = createRoomCodeRegistry(WEBSOCKET_CONFIG, 'fermi-showdown', import.meta.env.DEV);

export class GameStorage {
    private kv: KVStorage;
    private remote: WorkerGameRecordStore<GameRecord>;
    private platform: App.Platform;
    private hybridLoader: NamedSeatHybridGameLoader<GameRecord>;

    constructor(platform: App.Platform) {
        this.platform = platform;
        this.kv = new KVStorage(platform);
        this.remote = createWorkerGameRecordStore<GameRecord>({
            websocketConfig: WEBSOCKET_CONFIG,
            useLocal: () => !!(import.meta.env.DEV ?? false)
        });
        this.hybridLoader = createNamedSeatHybridGameLoader({
            loadKv: (gameId) => this.getKvGame(gameId),
            loadRemote: (gameId) => this.loadRemoteGame(gameId),
            onRemoteLoadFailed: (gameId, error) => {
                logger.warn(`[GameStorage] remote load failed for ${gameId}:`, error);
            }
        });
    }

    static create(platform: App.Platform): GameStorage {
        return new GameStorage(platform);
    }

    private gameKey(gameId: string): string {
        return `${GAME_PREFIX}${gameId}`;
    }

    private async getKvGame(gameId: string): Promise<GameRecord | null> {
        const game = await this.kv.get<GameRecord>(this.gameKey(gameId));
        if (!game || !isFermiGameRecord(game, gameId)) {
            return null;
        }
        return game;
    }

    private async loadRemoteGame(gameId: string): Promise<GameRecord | null> {
        const remote = await this.remote.loadGame(gameId);
        if (remote && isFermiGameRecord(remote, gameId)) {
            return remote;
        }
        if (remote) {
            logger.warn(
                `[GameStorage] Ignoring non-Fermi remote blob for ${gameId}; falling back to KV if present.`
            );
        }
        return null;
    }

    private async fetchGame(gameId: string): Promise<GameRecord | null> {
        return this.hybridLoader.fetchGame(gameId);
    }

    async loadGame(gameId: string): Promise<GameRecord | null> {
        const game = await this.fetchGame(gameId);
        if (!game) return null;
        if (!isFermiGameRecord(game, gameId)) {
            logger.warn(
                `[GameStorage] Ignoring blob for ${gameId}: not a Fermi game (wrong id or opened this URL on the Fermi app while the id belongs to another game).`
            );
            return null;
        }
        if (game.status === 'ACTIVE') {
            return this.syncActivePhases(game);
        }
        return game;
    }

    async loadLobbyGame(gameId: string): Promise<GameRecord | null> {
        return this.hybridLoader.loadLobbyGame(gameId, () => this.loadGame(gameId));
    }

    /**
     * Time-based phase transitions on read. Concurrent polls often race; reload once on version conflict
     * and return authoritative state instead of a locally advanced copy that never persisted.
     */
    private async syncActivePhases(game: GameRecord): Promise<GameRecord> {
        const gameId = game.gameId;
        for (let attempt = 0; attempt < 2; attempt++) {
            const now = Date.now();
            const prev = game.lastUpdateAt;
            if (!advanceFermiPhases(game, now)) {
                return game;
            }
            try {
                await this.saveGame(game, prev);
                WebSocketNotifications.gameUpdate(game).catch(() => {});
                return game;
            } catch (e) {
                if (e instanceof VersionConflictError) {
                    const fresh = await this.fetchGame(gameId);
                    if (fresh && isFermiGameRecord(fresh, gameId)) {
                        game = fresh;
                        continue;
                    }
                }
                logger.warn(`[GameStorage] auto-save after phase advance failed for ${gameId}:`, e);
                const fresh = await this.fetchGame(gameId);
                if (fresh && isFermiGameRecord(fresh, gameId)) return fresh;
                return game;
            }
        }
        const fresh = await this.fetchGame(gameId);
        return fresh && isFermiGameRecord(fresh, gameId) ? fresh : game;
    }

    async saveGame(game: GameRecord, expectedLastUpdateAt?: number): Promise<void> {
        return withRoomCode(roomCodes, game, () => this.persistGame(game, expectedLastUpdateAt));
    }

    private async persistGame(game: GameRecord, expectedLastUpdateAt?: number): Promise<void> {
        const key = this.gameKey(game.gameId);
        const existingKv = await this.getKvGame(game.gameId);
        const existing = await this.fetchGame(game.gameId);

        if (game.status === 'PENDING') {
            await withPendingGameSaveLock(game.gameId, async () => {
                const freshKv = await this.getKvGame(game.gameId);
                if (expectedLastUpdateAt !== undefined) {
                    assertPendingVersionUnchanged(expectedLastUpdateAt, freshKv);
                }
                game.lastUpdateAt = Date.now();
                await persistPendingLobbyRecord({
                    game,
                    expectedLastUpdateAt,
                    putKv: g => this.kv.put(key, g),
                    remote: this.remote,
                    bestEffortRemote: true
                });
                await this.syncOpenGamesList(game);
            });
            return;
        }

        const isLobbyActivation = existingKv?.status === 'PENDING' && game.status === 'ACTIVE';

        if (isLobbyActivation) {
            await withPendingGameSaveLock(game.gameId, async () => {
                const freshKv = await this.getKvGame(game.gameId);
                if (expectedLastUpdateAt !== undefined) {
                    assertPendingVersionUnchanged(expectedLastUpdateAt, freshKv);
                }
                await this.remote.saveGame(game.gameId, game, expectedLastUpdateAt ?? freshKv?.lastUpdateAt);
                await this.kv.delete(key).catch(() => {});
                await this.syncOpenGamesList(game);
            });
            return;
        }

        if (game.status === 'COMPLETED') {
            const wasAlreadyCompleted = existing?.status === 'COMPLETED';
            game.lastUpdateAt = Date.now();
            // KV is eventually consistent, so other players read the result from the Shared store.
            try {
                await this.saveRemote(game, existing, expectedLastUpdateAt);
            } catch (error) {
                if (error instanceof VersionConflictError) throw error;
                logger.warn(`[GameStorage] DO save failed for completed ${game.gameId}:`, error);
            }
            await this.kv.put(key, game);
            try {
                await this.remote.deleteGame(game.gameId, { delayMs: COMPLETED_RETENTION_MS });
            } catch (error) {
                logger.warn(`[GameStorage] DO delete failed for completed ${game.gameId}:`, error);
            }
            await this.syncOpenGamesList(game);
            if (!wasAlreadyCompleted) {
                await GameStatsService.create(this.platform).recordGameCompleted(game);
            }
            return;
        }

        await this.saveRemote(game, existing, expectedLastUpdateAt);
        await this.kv.delete(key).catch(() => {});
        await this.syncOpenGamesList(game);
    }

    private async saveRemote(
        game: GameRecord,
        existing: GameRecord | null,
        expectedLastUpdateAt?: number
    ): Promise<void> {
        try {
            await this.remote.saveGame(game.gameId, game, expectedLastUpdateAt);
        } catch (error) {
            if (error instanceof Error && (error as { name?: string }).name === 'RemoteVersionConflict') {
                throw new VersionConflictError(
                    game.gameId,
                    (error as { expectedLastUpdateAt?: number }).expectedLastUpdateAt ?? expectedLastUpdateAt ?? 0,
                    (error as { actualLastUpdateAt?: number }).actualLastUpdateAt ?? existing?.lastUpdateAt ?? 0,
                    'Game was modified by another request. Please retry.'
                );
            }
            throw error;
        }
    }

    async getOpenGames(): Promise<OpenGameInfo[]> {
        const list = await this.kv.get<OpenGamesList>(OPEN_GAMES_KEY);
        if (!list) return [];
        const now = Date.now();
        const recent: OpenGameInfo[] = [];
        const toPrune: string[] = [];
        for (const g of list.games) {
            if (now - g.createdAt <= STALE_GAME_TIMEOUT_MS) {
                recent.push(g);
            } else {
                toPrune.push(g.gameId);
            }
        }
        for (const gameId of toPrune) {
            await this.pruneStaleGame(gameId);
        }
        return recent;
    }

    async deleteGame(gameId: string): Promise<void> {
        await this.pruneStaleGame(gameId);
    }

    private async pruneStaleGame(gameId: string): Promise<void> {
        await this.removeFromOpenGamesList(gameId);
        await this.kv.delete(`${GAME_PREFIX}${gameId}`);
        try {
            await this.remote.deleteGame(gameId);
        } catch {
            /* ignore */
        }
        await roomCodes.release(gameId);
    }

    private async syncOpenGamesList(game: GameRecord): Promise<void> {
        if (game.status === 'PENDING') {
            await this.addToOpenGamesList(game);
        } else {
            await this.removeFromOpenGamesList(game.gameId);
        }
    }

    private async addToOpenGamesList(game: GameRecord): Promise<void> {
        if (game.status !== 'PENDING') return;
        const current = (await this.kv.get<OpenGamesList>(OPEN_GAMES_KEY)) || {
            games: [],
            lastUpdated: Date.now()
        };
        const info: OpenGameInfo = {
            gameId: game.gameId,
            roomCode: game.roomCode,
            hostSlotIndex: game.hostSlotIndex,
            status: game.status,
            createdAt: game.createdAt,
            playerCount: game.players.filter(p => p.name).length,
            maxPlayers: game.maxPlayers,
            players: game.players
        };
        const idx = current.games.findIndex(g => g.gameId === game.gameId);
        if (idx >= 0) current.games[idx] = info;
        else current.games.push(info);
        current.lastUpdated = Date.now();
        await this.kv.put(OPEN_GAMES_KEY, current);
    }

    private async removeFromOpenGamesList(gameId: string): Promise<void> {
        const current = await this.kv.get<OpenGamesList>(OPEN_GAMES_KEY);
        if (!current) return;
        current.games = current.games.filter(g => g.gameId !== gameId);
        current.lastUpdated = Date.now();
        await this.kv.put(OPEN_GAMES_KEY, current);
    }
}
