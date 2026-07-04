import { logger, assertPendingVersionUnchanged } from 'multiplayer-framework/shared';
import { KVStorage } from './KVStorage';
import { GameStatsService } from './storage/GameStatsService';
import type { GameRecord, OpenGameInfo } from '$lib/game/types';
import { STALE_GAME_TIMEOUT_MS } from '$lib/game/constants';
import { isSudokuGameRecord } from '$lib/game/guards';
import { advanceSudokuPhases } from '$lib/game/actions';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { WebSocketWorkerGameRecordStore } from './WebSocketWorkerGameRecordStore';

const GAME_PREFIX = 'sudoku_race_game:';

export class VersionConflictError extends Error {
    readonly gameId: string;
    readonly expectedLastUpdateAt: number;
    readonly actualLastUpdateAt: number;

    constructor(gameId: string, expectedLastUpdateAt: number, actualLastUpdateAt: number, message: string) {
        super(message);
        this.name = 'VersionConflictError';
        this.gameId = gameId;
        this.expectedLastUpdateAt = expectedLastUpdateAt;
        this.actualLastUpdateAt = actualLastUpdateAt;
    }
}

export class GameStorage {
    private kv: KVStorage;
    private remote: WebSocketWorkerGameRecordStore;
    private platform: App.Platform;

    constructor(platform: App.Platform) {
        this.platform = platform;
        this.kv = new KVStorage(platform);
        this.remote = new WebSocketWorkerGameRecordStore();
    }

    static create(platform: App.Platform): GameStorage {
        return new GameStorage(platform);
    }

    private async fetchGame(gameId: string): Promise<GameRecord | null> {
        try {
            const remote = await this.remote.loadGame(gameId);
            if (remote && isSudokuGameRecord(remote)) {
                return remote;
            }
            if (remote) {
                logger.warn(
                    `[GameStorage] Ignoring non-Sudoku remote blob for ${gameId}; falling back to KV if present.`
                );
            }
        } catch (error) {
            logger.warn(`[GameStorage] remote load failed for ${gameId}:`, error);
        }

        return this.kv.get<GameRecord>(`${GAME_PREFIX}${gameId}`);
    }

    async getGame(gameId: string): Promise<GameRecord | null> {
        const game = await this.fetchGame(gameId);
        if (!game) return null;
        if (!isSudokuGameRecord(game)) {
            logger.warn(`[GameStorage] Ignoring blob for ${gameId}: not a Sudoku Race game.`);
            return null;
        }
        if (game.status === 'ACTIVE') {
            return this.syncActivePhases(game);
        }
        return game;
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
                    if (fresh && isSudokuGameRecord(fresh)) {
                        game = fresh;
                        continue;
                    }
                }
                logger.warn(`[GameStorage] auto-save after phase advance failed for ${gameId}:`, e);
                const fresh = await this.fetchGame(gameId);
                if (fresh && isSudokuGameRecord(fresh)) return fresh;
                return game;
            }
        }
        const fresh = await this.fetchGame(gameId);
        return fresh && isSudokuGameRecord(fresh) ? fresh : game;
    }

    async saveGame(game: GameRecord, expectedLastUpdateAt?: number): Promise<void> {
        const key = `${GAME_PREFIX}${game.gameId}`;
        const existing = await this.fetchGame(game.gameId);
        game.lastUpdateAt = Date.now();

        if (game.status === 'PENDING') {
            if (expectedLastUpdateAt !== undefined) {
                assertPendingVersionUnchanged(expectedLastUpdateAt, existing);
            }
            game.lastUpdateAt = Date.now();
            await this.kv.put(key, game);
            return;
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
        await this.kv.put(key, game);
    }

    async getOpenGames(): Promise<OpenGameInfo[]> {
        const now = Date.now();
        const staleThreshold = now - STALE_GAME_TIMEOUT_MS;
        const result = await this.kv.list(GAME_PREFIX);
        const open: OpenGameInfo[] = [];
        const toPrune: string[] = [];

        for (const key of result.keys) {
            const gameId = key.name.startsWith(GAME_PREFIX)
                ? key.name.slice(GAME_PREFIX.length)
                : key.name;
            const game = await this.kv.get<GameRecord>(`${GAME_PREFIX}${gameId}`);
            if (!game || !isSudokuGameRecord(game)) continue;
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
            allowPencilMarks: s.allowPencilMarks,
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
