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
import { STALE_GAME_TIMEOUT_MS } from '#lib/game/constants.js';
import { isBabbleGameRecord } from '#lib/game/guards.js';
import { applyTurnTimeoutPass } from '#lib/game/play/apply.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';

const GAME_PREFIX = 'babble_game:';
const OPEN_GAMES_KEY = 'babble_open_games';

export class VersionConflictError extends FrameworkVersionConflictError {
    readonly gameId: string;

    constructor(gameId: string, expectedLastUpdateAt: number, actualLastUpdateAt: number, message: string) {
        super(expectedLastUpdateAt, actualLastUpdateAt, message);
        this.gameId = gameId;
    }
}

export const roomCodes = createRoomCodeRegistry(WEBSOCKET_CONFIG, 'babble', import.meta.env.DEV);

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
        if (!game || !isBabbleGameRecord(game, gameId)) {
            return null;
        }
        return game;
    }

    private async loadRemoteGame(gameId: string): Promise<GameRecord | null> {
        const remote = await this.remote.loadGame(gameId);
        if (remote && isBabbleGameRecord(remote, gameId)) {
            return remote;
        }
        if (remote) {
            logger.warn(
                `[GameStorage] Ignoring non-Babble remote blob for ${gameId}; falling back to KV if present.`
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
        if (!isBabbleGameRecord(game, gameId)) {
            logger.warn(`[GameStorage] Ignoring blob for ${gameId}: not a Babble game.`);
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

    private async syncActivePhases(game: GameRecord): Promise<GameRecord> {
        const gameId = game.gameId;
        for (let attempt = 0; attempt < 2; attempt++) {
            const now = Date.now();
            const prev = game.lastUpdateAt;
            const outcome = applyTurnTimeoutPass(game, now);
            if (!outcome) {
                return game;
            }
            try {
                await this.saveGame(game, prev);
                WebSocketNotifications.gameUpdate(game).catch(() => {});
                return game;
            } catch (e) {
                if (e instanceof VersionConflictError) {
                    const fresh = await this.fetchGame(gameId);
                    if (fresh && isBabbleGameRecord(fresh, gameId)) {
                        game = fresh;
                        continue;
                    }
                }
                logger.warn(`[GameStorage] auto-save after turn timeout failed for ${gameId}:`, e);
                const fresh = await this.fetchGame(gameId);
                if (fresh && isBabbleGameRecord(fresh, gameId)) return fresh;
                return game;
            }
        }
        const fresh = await this.fetchGame(gameId);
        return fresh && isBabbleGameRecord(fresh, gameId) ? fresh : game;
    }

    private async recordRoundStatsIfNeeded(game: GameRecord, existing: GameRecord | null): Promise<void> {
        if (game.status !== 'COMPLETED') return;
        if (existing?.status === 'COMPLETED') return;
        await GameStatsService.create(this.platform).recordGameCompleted(game);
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
                await this.kv.put(key, game);
                await this.syncOpenGamesList(game);
            });
            return;
        }

        if (game.status === 'COMPLETED') {
            if (expectedLastUpdateAt !== undefined && existing) {
                if (existing.status === 'COMPLETED') {
                    // Idempotent complete — keep the stored terminal record.
                    Object.assign(game, existing);
                    return;
                }
                if ((existing.lastUpdateAt ?? 0) !== expectedLastUpdateAt) {
                    throw new VersionConflictError(
                        game.gameId,
                        expectedLastUpdateAt,
                        existing.lastUpdateAt ?? 0,
                        'Game was modified by another request. Please retry.'
                    );
                }
            }
            game.lastUpdateAt = Date.now();
            await this.recordRoundStatsIfNeeded(game, existing);
            await this.kv.put(key, game);
            // Persist COMPLETED to the shared store before freeing the DO so a concurrent
            // refetch (gameUpdate → HTTP) still sees the terminal record if KV lags.
            try {
                await this.remote.saveGame(game.gameId, game, expectedLastUpdateAt);
            } catch (error) {
                logger.warn(`[GameStorage] DO save failed for completed ${game.gameId}:`, error);
            }
            try {
                await this.remote.deleteGame(game.gameId);
            } catch (error) {
                logger.warn(`[GameStorage] DO delete failed for completed ${game.gameId}:`, error);
            }
            await this.syncOpenGamesList(game);
            return;
        }

        // Never resurrect an ACTIVE body over a terminal COMPLETED record.
        if (existing?.status === 'COMPLETED') {
            throw new VersionConflictError(
                game.gameId,
                expectedLastUpdateAt ?? existing.lastUpdateAt ?? 0,
                existing.lastUpdateAt ?? 0,
                'Game is already completed.'
            );
        }

        await this.recordRoundStatsIfNeeded(game, existing);

        // Prefer caller-provided version so mutate-then-save retries detect conflicts
        // instead of overwriting a newer DO body. Fall back to meta only for legacy callers.
        let remoteExpectedVersion = isLobbyActivation ? undefined : expectedLastUpdateAt;
        if (game.status === 'ACTIVE' && !isLobbyActivation && expectedLastUpdateAt === undefined) {
            const metaVersion = await this.remote.loadGameMeta(game.gameId);
            if (metaVersion !== null) {
                remoteExpectedVersion = metaVersion;
            }
        }

        try {
            await this.remote.saveGame(game.gameId, game, remoteExpectedVersion);
        } catch (error) {
            if (error instanceof Error && (error as { name?: string }).name === 'RemoteVersionConflict') {
                throw new VersionConflictError(
                    game.gameId,
                    (error as { expectedLastUpdateAt?: number }).expectedLastUpdateAt ?? remoteExpectedVersion ?? 0,
                    (error as { actualLastUpdateAt?: number }).actualLastUpdateAt ?? existing?.lastUpdateAt ?? 0,
                    'Game was modified by another request. Please retry.'
                );
            }
            throw error;
        }
        await this.kv.put(key, game);
        await this.syncOpenGamesList(game);
    }

    async getOpenGames(): Promise<OpenGameInfo[]> {
        const list = await this.kv.get<OpenGamesList>(OPEN_GAMES_KEY);
        if (!list) return [];

        const now = Date.now();
        const staleThreshold = now - STALE_GAME_TIMEOUT_MS;
        const open: OpenGameInfo[] = [];
        const toPrune: string[] = [];

        for (const game of list.games) {
            if (game.createdAt < staleThreshold) {
                toPrune.push(game.gameId);
                continue;
            }
            if (game.status !== 'PENDING') continue;
            if (game.playerCount >= game.maxPlayers) continue;
            open.push(game);
        }

        for (const gameId of toPrune) {
            await this.pruneStaleGame(gameId);
        }

        return open.sort((a, b) => b.createdAt - a.createdAt);
    }

    private async syncOpenGamesList(game: GameRecord): Promise<void> {
        if (game.status === 'PENDING' && this.hasOpenLobbySlots(game)) {
            await this.addToOpenGamesList(game);
        } else {
            await this.removeFromOpenGamesList(game.gameId);
        }
    }

    private async addToOpenGamesList(game: GameRecord): Promise<void> {
        if (game.status !== 'PENDING' || !this.hasOpenLobbySlots(game)) return;

        const current = (await this.kv.get<OpenGamesList>(OPEN_GAMES_KEY)) || {
            games: [],
            lastUpdated: Date.now()
        };
        const info = this.toOpenGameInfo(game);
        const idx = current.games.findIndex(g => g.gameId === game.gameId);
        if (idx >= 0) {
            current.games[idx] = info;
        } else {
            current.games.push(info);
        }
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

    private hasOpenLobbySlots(game: GameRecord): boolean {
        return game.players.some(p => !p.name.trim());
    }

    private toOpenGameInfo(game: GameRecord): OpenGameInfo {
        return {
            gameId: game.gameId,
            roomCode: game.roomCode,
            hostSlotIndex: game.hostSlotIndex,
            status: game.status,
            createdAt: game.createdAt,
            playerCount: game.players.filter(p => p.name).length,
            maxPlayers: game.maxPlayers,
            playMode: game.babble.playMode,
            hintsEnabled: game.babble.hintsEnabled,
            turnSeconds: game.babble.turnSeconds,
            players: game.players
        };
    }

    async deleteGame(gameId: string): Promise<void> {
        await this.pruneStaleGame(gameId);
    }

    private async pruneStaleGame(gameId: string): Promise<void> {
        await this.removeFromOpenGamesList(gameId);
        await this.kv.delete(this.gameKey(gameId));
        try {
            await this.remote.deleteGame(gameId);
        } catch {
            /* ignore */
        }
        await roomCodes.release(gameId);
        await GameStatsService.create(this.platform).recordGameAbandoned(gameId);
    }
}
