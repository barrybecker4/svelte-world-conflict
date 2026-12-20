import { KVStorage } from './KVStorage';
import type { GameRecord, OpenGameInfo, OpenGamesList } from '#lib/game/types.js';
import { GameStatsService } from './storage/GameStatsService';
import {
    assertPendingVersionUnchanged,
    RemoteVersionConflictError,
    createRoomCodeRegistry,
    withRoomCode,
    createWorkerGameRecordStore,
    mergeNamedSeatKvAndRemote,
    persistPendingLobbyRecord,
    type WorkerGameRecordStore
} from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';

const OPEN_GAMES_KEY = 'csc_open_games';
const GAME_KEY_PREFIX = 'csc_game:';
const OPEN_GAME_MAX_AGE_MS = 20 * 60 * 1000;

export const roomCodes = createRoomCodeRegistry(WEBSOCKET_CONFIG, 'capablanca-shogi', import.meta.env.DEV);

export class GameStorage {
    private kv: KVStorage;
    private platform: App.Platform;
    private remote: WorkerGameRecordStore<GameRecord>;

    constructor(kv: KVStorage, platform: App.Platform) {
        this.kv = kv;
        this.platform = platform;
        this.remote = createWorkerGameRecordStore<GameRecord>({
            websocketConfig: WEBSOCKET_CONFIG,
            useLocal: () => !!(import.meta.env.DEV ?? false)
        });
    }

    static create(platform: App.Platform): GameStorage {
        return new GameStorage(new KVStorage(platform), platform);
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
                /* KV backup */
            }
            await this.kv.put(key, game);
            if (statusChanged) {
                await this.removeFromOpenGamesList(game.gameId);
                const statsService = GameStatsService.create(this.platform);
                await statsService.recordGameStarted(game);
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
            if (previous?.status !== 'COMPLETED') {
                const statsService = GameStatsService.create(this.platform);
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
            await this.deleteGame(gameId);
        }
        return recent;
    }

    async deleteGame(gameId: string): Promise<void> {
        await this.kv.delete(`${GAME_KEY_PREFIX}${gameId}`);
        try {
            await this.remote.deleteGame(gameId);
        } catch {
            /* ignore */
        }
        await roomCodes.release(gameId);
        await this.removeFromOpenGamesList(gameId);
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
