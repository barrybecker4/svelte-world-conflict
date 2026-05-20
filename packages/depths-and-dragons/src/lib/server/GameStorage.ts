import { logger } from 'multiplayer-framework/shared';
import { KVStorage } from './KVStorage';
import { WebSocketWorkerGameRecordStore } from './WebSocketWorkerGameRecordStore';
import type { GameRecord, OpenGameInfo, OpenGamesList } from '$lib/game/types';
import { STALE_GAME_TIMEOUT_MS } from '$lib/game/constants';
import { isDndGameRecord } from '$lib/game/guards';
import { normalizeGameRecord } from '$lib/game/normalizeGameRecord';
import { getScenarioById } from '$lib/game/scenario/scenarioBank';
import { bumpLastUpdateAt } from '$lib/game/gameVersion';
import { isConnectionError } from './networkUtils';
import { isKvFallbackAllowed, isLocalNodeDev } from './runtimeUtils';

const OPEN_GAMES_KEY = 'dnd_open_games';
const GAME_PREFIX = 'dnd_game:';

export class VersionConflictError extends Error {
    constructor(
        readonly gameId: string,
        message: string
    ) {
        super(message);
        this.name = 'VersionConflictError';
    }
}

export class GameStorage {
    private kv: KVStorage;
    private remote: WebSocketWorkerGameRecordStore;

    constructor(platform: App.Platform) {
        this.kv = new KVStorage(platform);
        this.remote = new WebSocketWorkerGameRecordStore();
    }

    static create(platform: App.Platform): GameStorage {
        return new GameStorage(platform);
    }

    private async fetchGame(gameId: string): Promise<GameRecord | null> {
        try {
            const remote = await this.remote.loadGame(gameId);
            if (remote) return remote;
        } catch (error) {
            logger.warn(`[GameStorage] remote load failed for ${gameId}:`, error);
        }
        return this.kv.get<GameRecord>(`${GAME_PREFIX}${gameId}`);
    }

    async getGame(gameId: string): Promise<GameRecord | null> {
        const game = await this.fetchGame(gameId);
        if (!game) return null;
        if (!isDndGameRecord(game)) return null;
        return normalizeGameRecord(game);
    }

    /**
     * Load, mutate, and save with optimistic locking; retries on version conflict.
     */
    async saveGameWithRetry(
        gameId: string,
        mutate: (game: GameRecord) => void,
        maxAttempts = 3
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
            return;
        }

        if (game.status === 'COMPLETED') {
            await this.kv.put(key, game);
            try {
                await this.remote.deleteGame(game.gameId);
            } catch {
                /* ignore */
            }
            await this.syncOpenGamesList(game);
            return;
        }

        try {
            await this.remote.saveGame(game.gameId, game, expectedLastUpdateAt);
            await this.kv.put(key, game);
        } catch (error) {
            if (error instanceof Error && error.name === 'RemoteVersionConflict') {
                throw new VersionConflictError(game.gameId, 'Game was modified. Please retry.');
            }
            const allowFallback = isKvFallbackAllowed() || (isLocalNodeDev() && isConnectionError(error));
            if (!allowFallback) throw error;
            if (isConnectionError(error)) {
                logger.debug(
                    `[GameStorage] worker unreachable for ${game.gameId}, saving ACTIVE game to KV. ` +
                        'Start npm run dev:websocket for real-time sync.'
                );
            } else {
                logger.warn(`[GameStorage] remote save failed for ${game.gameId}, using KV:`, error);
            }
            await this.kv.put(key, game);
        }
        await this.syncOpenGamesList(game);
    }

    async getOpenGames(): Promise<OpenGameInfo[]> {
        const list = await this.kv.get<OpenGamesList>(OPEN_GAMES_KEY);
        if (!list) return [];
        const now = Date.now();
        return list.games
            .filter((g) => now - g.createdAt <= STALE_GAME_TIMEOUT_MS)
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
