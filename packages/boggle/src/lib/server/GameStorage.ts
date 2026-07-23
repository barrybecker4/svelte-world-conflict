import {
    logger,
    assertPendingVersionUnchanged,
    VersionConflictError as FrameworkVersionConflictError,
    withPendingGameSaveLock,
    createWorkerGameRecordStore,
    type WorkerGameRecordStore
} from 'multiplayer-framework/shared';
import { KVStorage } from './KVStorage';
import { GameStatsService } from './storage/GameStatsService';
import type { GameRecord, OpenGameInfo, OpenGamesList } from '$lib/game/types';
import { resolveBoardSize, STALE_GAME_TIMEOUT_MS } from '$lib/game/constants';
import { isBoggleGameRecord } from '$lib/game/guards';
import { advanceBogglePhases } from '$lib/game/phases';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';

const GAME_PREFIX = 'boggle_game:';
const OPEN_GAMES_KEY = 'boggle_open_games';

export class VersionConflictError extends FrameworkVersionConflictError {
    readonly gameId: string;

    constructor(gameId: string, expectedLastUpdateAt: number, actualLastUpdateAt: number, message: string) {
        super(expectedLastUpdateAt, actualLastUpdateAt, message);
        this.gameId = gameId;
    }
}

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

    private gameKey(gameId: string): string {
        return `${GAME_PREFIX}${gameId}`;
    }

    private async getKvGame(gameId: string): Promise<GameRecord | null> {
        const game = await this.kv.get<GameRecord>(this.gameKey(gameId));
        if (!game || !isBoggleGameRecord(game, gameId)) {
            return null;
        }
        return game;
    }

    private async fetchGame(gameId: string): Promise<GameRecord | null> {
        const kvGame = await this.getKvGame(gameId);
        let remoteGame: GameRecord | null = null;

        try {
            const remote = await this.remote.loadGame(gameId);
            if (remote && isBoggleGameRecord(remote, gameId)) {
                remoteGame = remote;
            } else if (remote) {
                logger.warn(
                    `[GameStorage] Ignoring non-Boggle remote blob for ${gameId}; falling back to KV if present.`
                );
            }
        } catch (error) {
            logger.warn(`[GameStorage] remote load failed for ${gameId}:`, error);
        }

        if (remoteGame?.status === 'ACTIVE' || remoteGame?.status === 'COMPLETED') {
            return remoteGame;
        }

        if (kvGame?.status === 'PENDING') {
            if (remoteGame?.status === 'ACTIVE' && remoteGame.lastUpdateAt >= kvGame.lastUpdateAt) {
                return remoteGame;
            }
            return kvGame;
        }

        return remoteGame ?? kvGame;
    }

    async loadGame(gameId: string): Promise<GameRecord | null> {
        const game = await this.fetchGame(gameId);
        if (!game) return null;
        if (!isBoggleGameRecord(game, gameId)) {
            logger.warn(`[GameStorage] Ignoring blob for ${gameId}: not a Boggle game.`);
            return null;
        }
        if (game.status === 'ACTIVE') {
            return this.syncActivePhases(game);
        }
        return game;
    }

    /**
     * Lobby join reads prefer KV while PENDING, but still merge DO when it has a newer ACTIVE
     * record so a successful lobby activation is not hidden behind stale KV (retry loops).
     */
    async loadLobbyGame(gameId: string): Promise<GameRecord | null> {
        const kvGame = await this.getKvGame(gameId);
        if (!kvGame) {
            return this.loadGame(gameId);
        }
        if (kvGame.status !== 'PENDING') {
            return this.loadGame(gameId);
        }

        try {
            const remote = await this.remote.loadGame(gameId);
            if (remote && isBoggleGameRecord(remote, gameId) && remote.status === 'ACTIVE') {
                if (remote.lastUpdateAt >= kvGame.lastUpdateAt) {
                    return remote;
                }
            }
        } catch (error) {
            logger.warn(`[GameStorage] remote load failed for lobby ${gameId}:`, error);
        }

        return kvGame;
    }

    private async syncActivePhases(game: GameRecord): Promise<GameRecord> {
        const gameId = game.gameId;
        for (let attempt = 0; attempt < 2; attempt++) {
            const now = Date.now();
            const prev = game.lastUpdateAt;
            if (!advanceBogglePhases(game, now)) {
                return game;
            }
            try {
                await this.saveGame(game, prev);
                WebSocketNotifications.gameUpdate(game).catch(() => {});
                return game;
            } catch (e) {
                if (e instanceof VersionConflictError) {
                    const fresh = await this.fetchGame(gameId);
                    if (fresh && isBoggleGameRecord(fresh, gameId)) {
                        game = fresh;
                        continue;
                    }
                }
                logger.warn(`[GameStorage] auto-save after phase advance failed for ${gameId}:`, e);
                const fresh = await this.fetchGame(gameId);
                if (fresh && isBoggleGameRecord(fresh, gameId)) return fresh;
                return game;
            }
        }
        const fresh = await this.fetchGame(gameId);
        return fresh && isBoggleGameRecord(fresh, gameId) ? fresh : game;
    }

    private async recordRoundStatsIfNeeded(game: GameRecord, existing: GameRecord | null): Promise<void> {
        if (!game.boggle.breakdown) return;
        if (game.boggle.roundStatsRecorded || existing?.boggle.roundStatsRecorded) return;
        if (game.boggle.phase !== 'RESULTS' && game.status !== 'COMPLETED') return;

        await GameStatsService.create(this.platform).recordRoundCompleted(game);
        game.boggle.roundStatsRecorded = true;
    }

    async saveGame(game: GameRecord, expectedLastUpdateAt?: number): Promise<void> {
        const key = this.gameKey(game.gameId);
        const existingKv = await this.getKvGame(game.gameId);
        const existing = await this.fetchGame(game.gameId);

        if (game.status === 'PENDING') {
            await withPendingGameSaveLock(game.gameId, async () => {
                const freshKv = await this.getKvGame(game.gameId);
                if (expectedLastUpdateAt !== undefined) {
                    assertPendingVersionUnchanged(expectedLastUpdateAt, freshKv);
                }
                try {
                    await this.remote.deleteGame(game.gameId);
                } catch (error) {
                    logger.warn(
                        `[GameStorage] Could not clear stale DO record before saving PENDING game ${game.gameId}:`,
                        error
                    );
                }
                game.lastUpdateAt = Date.now();
                await this.kv.put(key, game);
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
                try {
                    await this.remote.deleteGame(game.gameId);
                } catch (error) {
                    logger.warn(`[GameStorage] Could not clear DO before lobby activation for ${game.gameId}:`, error);
                }
                await this.remote.saveGame(game.gameId, game, undefined);
                await this.kv.put(key, game);
                await this.syncOpenGamesList(game);
            });
            return;
        }

        if (game.status === 'COMPLETED') {
            await this.recordRoundStatsIfNeeded(game, existing);
            await this.kv.put(key, game);
            try {
                await this.remote.deleteGame(game.gameId);
            } catch (error) {
                logger.warn(`[GameStorage] DO delete failed for completed ${game.gameId}:`, error);
            }
            await this.syncOpenGamesList(game);
            return;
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
            status: game.status,
            createdAt: game.createdAt,
            playerCount: game.players.filter(p => p.name).length,
            maxPlayers: game.maxPlayers,
            roundDurationMinutes: Math.round(game.boggle.roundDurationMs / 60_000),
            boardSize: resolveBoardSize(game.boggle.boardSize),
            players: game.players
        };
    }

    private async pruneStaleGame(gameId: string): Promise<void> {
        await this.removeFromOpenGamesList(gameId);
        await this.kv.delete(this.gameKey(gameId));
        try {
            await this.remote.deleteGame(gameId);
        } catch {
            /* ignore */
        }
        await GameStatsService.create(this.platform).recordGameAbandoned(gameId);
    }
}
