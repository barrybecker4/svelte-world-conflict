import {
    logger,
    assertPendingVersionUnchanged,
    VersionConflictError as FrameworkVersionConflictError,
    createWorkerGameRecordStore,
    type WorkerGameRecordStore
} from 'multiplayer-framework/shared';
import { KVStorage } from './KVStorage';
import { GameStatsService } from './storage/GameStatsService';
import type { GameRecord, OpenGameInfo } from '$lib/game/types';
import { STALE_GAME_TIMEOUT_MS } from '$lib/game/constants';
import { isSudokuGameRecord } from '$lib/game/guards';
import { advanceSudokuPhases } from '$lib/game/actions';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
import { isConnectionError } from './networkUtils';

const GAME_PREFIX = 'sudoku_race_game:';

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
        if (!game || !isSudokuGameRecord(game, gameId)) {
            return null;
        }
        return game;
    }

    private async fetchGame(gameId: string): Promise<GameRecord | null> {
        const kvGame = await this.getKvGame(gameId);
        let remoteGame: GameRecord | null = null;

        try {
            const remote = await this.remote.loadGame(gameId);
            if (remote && isSudokuGameRecord(remote, gameId)) {
                remoteGame = remote;
            } else if (remote) {
                logger.warn(
                    `[GameStorage] Ignoring non-Sudoku remote blob for ${gameId}; falling back to KV if present.`
                );
            }
        } catch (error) {
            logger.warn(`[GameStorage] remote load failed for ${gameId}:`, error);
        }

        // COMPLETED games are KV-only (DO is deleted on finish). A stale DO ACTIVE record
        // must not shadow the terminal KV blob or other players never see the puzzle solved.
        if (kvGame?.status === 'COMPLETED') {
            return kvGame;
        }

        if (remoteGame?.status === 'ACTIVE' || remoteGame?.status === 'COMPLETED') {
            return remoteGame;
        }

        if (kvGame?.status === 'ACTIVE' || kvGame?.status === 'COMPLETED') {
            return kvGame;
        }

        if (kvGame?.status === 'PENDING') {
            return kvGame;
        }

        return remoteGame ?? kvGame;
    }

    async getGame(gameId: string): Promise<GameRecord | null> {
        const game = await this.fetchGame(gameId);
        if (!game) return null;
        if (!isSudokuGameRecord(game, gameId)) {
            logger.warn(`[GameStorage] Ignoring blob for ${gameId}: not a Sudoku Race game.`);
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
    async getLobbyGame(gameId: string): Promise<GameRecord | null> {
        const kvGame = await this.getKvGame(gameId);
        if (!kvGame) {
            return this.getGame(gameId);
        }
        if (kvGame.status !== 'PENDING') {
            return this.getGame(gameId);
        }

        try {
            const remote = await this.remote.loadGame(gameId);
            if (remote && isSudokuGameRecord(remote, gameId) && remote.status === 'ACTIVE') {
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
            if (!advanceSudokuPhases(game, now)) {
                return game;
            }
            try {
                await this.saveGame(game, prev);
                WebSocketNotifications.gameUpdate(game).catch(() => {});
                return game;
            } catch (e) {
                if (e instanceof VersionConflictError) {
                    const fresh = await this.fetchGame(gameId);
                    if (fresh && isSudokuGameRecord(fresh, gameId)) {
                        game = fresh;
                        continue;
                    }
                }
                logger.warn(`[GameStorage] auto-save after phase advance failed for ${gameId}:`, e);
                const fresh = await this.fetchGame(gameId);
                if (fresh && isSudokuGameRecord(fresh, gameId)) return fresh;
                return game;
            }
        }
        const fresh = await this.fetchGame(gameId);
        return fresh && isSudokuGameRecord(fresh, gameId) ? fresh : game;
    }

    async saveGame(game: GameRecord, expectedLastUpdateAt?: number): Promise<void> {
        const key = this.gameKey(game.gameId);
        const existingKv = await this.getKvGame(game.gameId);

        if (game.status === 'PENDING') {
            if (expectedLastUpdateAt !== undefined) {
                assertPendingVersionUnchanged(expectedLastUpdateAt, existingKv);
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
            return;
        }

        const isLobbyActivation = existingKv?.status === 'PENDING' && game.status === 'ACTIVE';

        if (isLobbyActivation && expectedLastUpdateAt !== undefined) {
            assertPendingVersionUnchanged(expectedLastUpdateAt, existingKv);
            try {
                await this.remote.deleteGame(game.gameId);
            } catch (error) {
                logger.warn(`[GameStorage] Could not clear DO before lobby activation for ${game.gameId}:`, error);
            }
        }

        if (game.status === 'COMPLETED') {
            await this.kv.put(key, game);
            try {
                await this.remote.deleteGame(game.gameId);
            } catch (error) {
                logger.warn(`[GameStorage] DO delete failed for completed ${game.gameId}:`, error);
            }
            return;
        }

        let remoteExpectedVersion = isLobbyActivation ? undefined : expectedLastUpdateAt;
        if (game.status === 'ACTIVE' && !isLobbyActivation) {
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
                    (error as { actualLastUpdateAt?: number }).actualLastUpdateAt ?? 0,
                    'Game was modified by another request. Please retry.'
                );
            }
            if (!import.meta.env.DEV || !isConnectionError(error)) {
                throw error;
            }
            logger.warn(
                `[GameStorage] worker unreachable for ${game.gameId}; saving to KV only. ` +
                    'Run npm run dev:websocket for DO sync.'
            );
            game.lastUpdateAt = game.lastUpdateAt || Date.now();
        }

        await this.kv.put(key, game);
    }

    async getOpenGames(): Promise<OpenGameInfo[]> {
        const now = Date.now();
        const staleThreshold = now - STALE_GAME_TIMEOUT_MS;
        const result = await this.kv.list(GAME_PREFIX);
        const open: OpenGameInfo[] = [];
        const toPrune: string[] = [];

        for (const key of result.keys) {
            const gameId = key.name.startsWith(GAME_PREFIX) ? key.name.slice(GAME_PREFIX.length) : key.name;
            const game = await this.kv.get<GameRecord>(`${GAME_PREFIX}${gameId}`);
            if (!game || !isSudokuGameRecord(game, game.gameId)) continue;
            if (game.status !== 'PENDING') continue;
            if (!this.hasOpenLobbySlots(game)) continue;

            if (game.createdAt < staleThreshold) {
                toPrune.push(gameId);
                continue;
            }

            open.push(this.toOpenGameInfo(game));
        }

        for (const gameId of toPrune) {
            await this.pruneStaleGame(gameId);
        }

        return open.sort((a, b) => b.createdAt - a.createdAt);
    }

    private hasOpenLobbySlots(game: GameRecord): boolean {
        return game.players.some(p => !p.name.trim());
    }

    private toOpenGameInfo(game: GameRecord): OpenGameInfo {
        const s = game.sudoku.settings;
        return {
            gameId: game.gameId,
            status: game.status,
            createdAt: game.createdAt,
            playerCount: game.players.filter(p => p.name).length,
            maxPlayers: game.maxPlayers,
            playMode: s.playMode,
            difficulty: s.difficulty,
            gridSize: s.gridSize,
            allowValidation: s.allowValidation,
            showValidationReasons: s.showValidationReasons,
            allowPencilMarks: s.allowPencilMarks,
            allowCellNotes: s.allowCellNotes,
            players: game.players
        };
    }

    private async pruneStaleGame(gameId: string): Promise<void> {
        await this.kv.delete(`${GAME_PREFIX}${gameId}`);
        try {
            await this.remote.deleteGame(gameId);
        } catch {
            /* ignore */
        }
        await GameStatsService.create(this.platform).recordGameAbandoned(gameId);
    }
}
