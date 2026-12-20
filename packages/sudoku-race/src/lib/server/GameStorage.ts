import {
    logger,
    assertPendingVersionUnchanged,
    VersionConflictError as FrameworkVersionConflictError,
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
import { isSudokuGameRecord } from '#lib/game/guards.js';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
import { isConnectionError } from './networkUtils';

const GAME_PREFIX = 'sudoku_race_game:';
const OPEN_GAMES_KEY = 'sudoku_race_open_games';

export class VersionConflictError extends FrameworkVersionConflictError {
    readonly gameId: string;

    constructor(gameId: string, expectedLastUpdateAt: number, actualLastUpdateAt: number, message: string) {
        super(expectedLastUpdateAt, actualLastUpdateAt, message);
        this.gameId = gameId;
    }
}

export const roomCodes = createRoomCodeRegistry(WEBSOCKET_CONFIG, 'sudoku-race', import.meta.env.DEV);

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
        if (!game || !isSudokuGameRecord(game, gameId)) {
            return null;
        }
        return game;
    }

    private async loadRemoteGame(gameId: string): Promise<GameRecord | null> {
        const remote = await this.remote.loadGame(gameId);
        if (remote && isSudokuGameRecord(remote, gameId)) {
            return remote;
        }
        if (remote) {
            logger.warn(
                `[GameStorage] Ignoring non-Sudoku remote blob for ${gameId}; falling back to KV if present.`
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
        if (!isSudokuGameRecord(game, gameId)) {
            logger.warn(`[GameStorage] Ignoring blob for ${gameId}: not a Sudoku Race game.`);
            return null;
        }
        return game;
    }

    async loadLobbyGame(gameId: string): Promise<GameRecord | null> {
        return this.hybridLoader.loadLobbyGame(gameId, () => this.loadGame(gameId));
    }

    async saveGame(game: GameRecord, expectedLastUpdateAt?: number): Promise<void> {
        return withRoomCode(roomCodes, game, () => this.persistGame(game, expectedLastUpdateAt));
    }

    private async persistGame(game: GameRecord, expectedLastUpdateAt?: number): Promise<void> {
        const key = this.gameKey(game.gameId);
        const existingKv = await this.getKvGame(game.gameId);

        if (game.status === 'PENDING') {
            if (expectedLastUpdateAt !== undefined) {
                assertPendingVersionUnchanged(expectedLastUpdateAt, existingKv);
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
            await this.syncOpenGamesList(game);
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
        await this.syncOpenGamesList(game);
    }

    async getOpenGames(): Promise<OpenGameInfo[]> {
        const list = await this.kv.get<OpenGamesList>(OPEN_GAMES_KEY);
        if (!list?.games) return [];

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

        const stored = await this.kv.get<OpenGamesList>(OPEN_GAMES_KEY);
        const current: OpenGamesList = stored?.games
            ? stored
            : {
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
        if (!current?.games) return;
        current.games = current.games.filter(g => g.gameId !== gameId);
        current.lastUpdated = Date.now();
        await this.kv.put(OPEN_GAMES_KEY, current);
    }

    private hasOpenLobbySlots(game: GameRecord): boolean {
        return game.players.some(p => !p.name.trim());
    }

    private toOpenGameInfo(game: GameRecord): OpenGameInfo {
        const s = game.sudoku.settings;
        return {
            gameId: game.gameId,
            roomCode: game.roomCode,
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
            mistakeLimit: s.mistakeLimit,
            players: game.players
        };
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
        await GameStatsService.create(this.platform).recordGameAbandoned(gameId);
    }
}
