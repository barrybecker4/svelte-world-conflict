import { KVStorage } from './KVStorage';
import type { GameRecord, OpenGameInfo, OpenGamesList } from '$lib/game/types';
import { assertPendingVersionUnchanged } from 'multiplayer-framework/shared';

const OPEN_GAMES_KEY = 'ttt_open_games';
const OPEN_GAME_MAX_AGE_MS = 20 * 60 * 1000; // 20 minutes

export class GameStorage {
    private kv: KVStorage;

    constructor(kv: KVStorage) {
        this.kv = kv;
    }

    static create(platform: App.Platform): GameStorage {
        return new GameStorage(new KVStorage(platform));
    }

    async getLobbyGame(gameId: string): Promise<GameRecord | null> {
        return this.getGame(gameId);
    }

    async getGame(gameId: string): Promise<GameRecord | null> {
        return this.kv.get<GameRecord>(`ttt_game:${gameId}`);
    }

    async saveGame(game: GameRecord, expectedLastUpdateAt?: number): Promise<void> {
        if (expectedLastUpdateAt !== undefined) {
            const current = await this.getGame(game.gameId);
            assertPendingVersionUnchanged(expectedLastUpdateAt, current);
        }

        const previous = await this.getGame(game.gameId);
        const statusChanged = !previous || previous.status !== game.status;

        await this.kv.put(`ttt_game:${game.gameId}`, game);

        if (statusChanged) {
            if (game.status === 'ACTIVE' || game.status === 'COMPLETED') {
                await this.removeFromOpenGamesList(game.gameId);
            } else if (game.status === 'PENDING') {
                await this.addToOpenGamesList(game);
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

    private async pruneStaleGame(gameId: string): Promise<void> {
        await this.removeFromOpenGamesList(gameId);
        await this.kv.delete(`ttt_game:${gameId}`);
    }

    private async addToOpenGamesList(game: GameRecord): Promise<void> {
        if (game.status !== 'PENDING') return;
        const current = (await this.kv.get<OpenGamesList>(OPEN_GAMES_KEY)) || {
            games: [],
            lastUpdated: Date.now()
        };
        const info: OpenGameInfo = {
            gameId: game.gameId,
            status: game.status,
            createdAt: game.createdAt,
            playerCount: game.players.filter(p => p.name).length,
            maxPlayers: 2,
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
