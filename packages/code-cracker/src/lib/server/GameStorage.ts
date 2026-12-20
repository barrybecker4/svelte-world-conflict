import { KVStorage } from './KVStorage';
import type { GameRecord, OpenGameInfo, OpenGamesList } from '#lib/game/types.js';
import {
    assertPendingVersionUnchanged,
    createRoomCodeRegistry,
    withRoomCode,
    createWorkerGameRecordStore,
    mergeNamedSeatKvAndRemote,
    persistPendingLobbyRecord,
    type WorkerGameRecordStore
} from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';

const OPEN_GAMES_KEY = 'cc_open_games';
const OPEN_GAME_MAX_AGE_MS = 20 * 60 * 1000;
const GAME_KEY_PREFIX = 'cc_game:';

export const roomCodes = createRoomCodeRegistry(WEBSOCKET_CONFIG, 'code-cracker', import.meta.env.DEV);

export class GameStorage {
    private kv: KVStorage;
    private remote: WorkerGameRecordStore<GameRecord>;

    constructor(kv: KVStorage) {
        this.kv = kv;
        this.remote = createWorkerGameRecordStore<GameRecord>({
            websocketConfig: WEBSOCKET_CONFIG,
            useLocal: () => !!(import.meta.env.DEV ?? false)
        });
    }

    static create(platform: App.Platform): GameStorage {
        return new GameStorage(new KVStorage(platform));
    }

    async loadLobbyGame(gameId: string): Promise<GameRecord | null> {
        return this.loadGame(gameId);
    }

    private async getKvGame(gameId: string): Promise<GameRecord | null> {
        return this.kv.get<GameRecord>(`${GAME_KEY_PREFIX}${gameId}`);
    }

    async loadGame(gameId: string): Promise<GameRecord | null> {
        const kvGame = await this.getKvGame(gameId);
        const remoteGame = await this.remote.loadGame(gameId);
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

        const key = `${GAME_KEY_PREFIX}${game.gameId}`;

        if (game.status === 'PENDING') {
            await this.savePending(game, key, expectedLastUpdateAt);
            return;
        }

        if (game.status === 'ACTIVE') {
            await this.saveActive(game, key, expectedLastUpdateAt);
            return;
        }

        await this.saveTerminal(game, key);
    }

    private async savePending(
        game: GameRecord,
        key: string,
        expectedLastUpdateAt?: number
    ): Promise<void> {
        await persistPendingLobbyRecord({
            game,
            expectedLastUpdateAt,
            putKv: g => this.kv.put(key, g),
            remote: this.remote,
            bestEffortRemote: false
        });
        await this.addToOpenGamesList(game);
    }

    private async saveActive(
        game: GameRecord,
        key: string,
        expectedLastUpdateAt?: number
    ): Promise<void> {
        const saved = await this.remote.saveGame(game.gameId, game, expectedLastUpdateAt);
        if (typeof saved.lastUpdateAt === 'number') {
            game.lastUpdateAt = saved.lastUpdateAt;
        }
        await this.kv.put(key, game);
        await this.removeFromOpenGamesList(game.gameId);
    }

    private async saveTerminal(game: GameRecord, key: string): Promise<void> {
        await this.kv.put(key, game);
        await this.remote.deleteGame(game.gameId);
        await this.removeFromOpenGamesList(game.gameId);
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
        await this.removeFromOpenGamesList(gameId);
        await this.kv.delete(`${GAME_KEY_PREFIX}${gameId}`);
        await this.remote.deleteGame(gameId);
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
            maxPlayers: players.length,
            players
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
