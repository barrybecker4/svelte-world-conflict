import { KVStorage } from './KVStorage';
import { GameStatsService } from './storage/GameStatsService';
import type { GameRecord, OpenGameInfo, OpenGamesList } from '$lib/game/types';
import { assertPendingVersionUnchanged, logger } from 'multiplayer-framework/shared';

const OPEN_GAMES_KEY = 'qttt_open_games';
const OPEN_GAME_MAX_AGE_MS = 20 * 60 * 1000;

export class GameStorage {
    private kv: KVStorage;
    private platform: App.Platform | null = null;

    constructor(kv: KVStorage, platform?: App.Platform) {
        this.kv = kv;
        this.platform = platform ?? null;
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

    async loadGame(gameId: string): Promise<GameRecord | null> {
        const game = await this.kv.get<GameRecord>(`qttt_game:${gameId}`);
        if (game && game.lastUpdateAt == null) {
            game.lastUpdateAt = game.lastMoveAt ?? game.createdAt;
        }
        return game;
    }

    /** @deprecated Prefer loadGame — kept for older call sites. */
    async getGame(gameId: string): Promise<GameRecord | null> {
        return this.loadGame(gameId);
    }

    async saveGame(game: GameRecord, expectedLastUpdateAt?: number): Promise<void> {
        if (expectedLastUpdateAt !== undefined) {
            const current = await this.loadGame(game.gameId);
            assertPendingVersionUnchanged(expectedLastUpdateAt, current);
        }

        const previous = await this.loadGame(game.gameId);
        const statusChanged = !previous || previous.status !== game.status;

        await this.kv.put(`qttt_game:${game.gameId}`, game);

        if (game.status === 'PENDING') {
            await this.addToOpenGamesList(game);
        } else if (statusChanged && (game.status === 'ACTIVE' || game.status === 'COMPLETED')) {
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

    private async pruneStaleGame(gameId: string): Promise<void> {
        const game = await this.loadGame(gameId);
        await this.removeFromOpenGamesList(gameId);
        if (game && game.status !== 'COMPLETED') {
            const statsService = this.getStatsService();
            if (statsService) {
                await statsService.recordGameAbandoned(gameId);
            }
        }
        await this.kv.delete(`qttt_game:${gameId}`);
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
