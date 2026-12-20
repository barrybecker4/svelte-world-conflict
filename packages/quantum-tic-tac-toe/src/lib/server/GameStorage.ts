import { KVStorage } from './KVStorage';
import { GameStatsService } from './storage/GameStatsService';
import type { GameRecord, OpenGameInfo, OpenGamesList } from '#lib/game/types.js';
import {
    assertPendingVersionUnchanged,
    RemoteVersionConflictError,
    createRoomCodeRegistry,
    withRoomCode,
    createWorkerGameRecordStore,
    logger,
    mergeNamedSeatKvAndRemote,
    persistPendingLobbyRecord,
    type WorkerGameRecordStore
} from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';

const OPEN_GAMES_KEY = 'qttt_open_games';
const OPEN_GAME_MAX_AGE_MS = 20 * 60 * 1000;
const GAME_KEY_PREFIX = 'qttt_game:';

export const roomCodes = createRoomCodeRegistry(WEBSOCKET_CONFIG, 'quantum-tic-tac-toe', import.meta.env.DEV);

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
        if (!this.platform) {
            logger.warn('No platform available for GameStatsService');
            return null;
        }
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

    async loadGame(gameId: string): Promise<GameRecord | null> {
        const kvGame = await this.getKvGame(gameId);
        let remoteGame: GameRecord | null = null;
        try {
            remoteGame = await this.remote.loadGame(gameId);
        } catch {
            /* fall through */
        }
        return mergeNamedSeatKvAndRemote(kvGame, remoteGame);
    }

    /** @deprecated Prefer loadGame — kept for older call sites. */
    async getGame(gameId: string): Promise<GameRecord | null> {
        return this.loadGame(gameId);
    }

    async saveGame(game: GameRecord, expectedLastUpdateAt?: number): Promise<void> {
        return withRoomCode(roomCodes, game, () => this.persistGame(game, expectedLastUpdateAt));
    }

    private async persistGame(game: GameRecord, expectedLastUpdateAt?: number): Promise<void> {
        if (expectedLastUpdateAt !== undefined) {
            const current = await this.loadGame(game.gameId);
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
                if (previous?.status === 'PENDING' && error instanceof RemoteVersionConflictError) throw error;
                logger.warn(`[GameStorage] ACTIVE remote save failed for ${game.gameId}:`, error);
            }
            await this.kv.put(key, game);
            if (statusChanged) {
                await this.removeFromOpenGamesList(game.gameId);
            }
            return;
        }

        await this.kv.put(key, game);
        try {
            await this.remote.deleteGame(game.gameId);
        } catch {
            /* ignore */
        }
        if (statusChanged) {
            await this.removeFromOpenGamesList(game.gameId);
        }

        if (statusChanged && game.status === 'COMPLETED') {
            const statsService = this.getStatsService();
            if (statsService) {
                await statsService.recordGameCompleted(game);
            }
        }
    }

    async getOpenGames(): Promise<OpenGameInfo[]> {
        const list = await this.kv.get<OpenGamesList>(OPEN_GAMES_KEY);
        if (!list) return [];
        const now = Date.now();
        const recent: OpenGameInfo[] = [];
        const toPrune: string[] = [];
        for (const g of list.games) {
            if (now - g.createdAt <= OPEN_GAME_MAX_AGE_MS) {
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
        const game = await this.loadGame(gameId);
        await this.removeFromOpenGamesList(gameId);
        if (game && game.status !== 'COMPLETED') {
            const statsService = this.getStatsService();
            if (statsService) {
                await statsService.recordGameAbandoned(gameId);
            }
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
        const info: OpenGameInfo = {
            gameId: game.gameId,
            roomCode: game.roomCode,
            status: game.status,
            createdAt: game.createdAt,
            playerCount: game.players.filter(p => p.name).length,
            maxPlayers: 2,
            players: game.players,
            hostSlotIndex: game.hostSlotIndex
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
