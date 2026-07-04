import { KVStorage } from '../KVStorage';
import type { DailyGameStats, StatsError } from './types';
import type { GameRecord } from '$lib/game/types';
import { isSudokuGameRecord } from '$lib/game/guards';
import { logger } from 'multiplayer-framework/shared';

const STATS_KEY_PREFIX = 'sudoku_race_stats:';

function createEmptyStats(date: string): DailyGameStats {
    return {
        date,
        completedGames: 0,
        incompleteGames: 0,
        gamesStarted: 0,
        gamesWithMultipleHumans: 0,
        totalHumanPlayers: 0,
        totalAiPlayers: 0,
        startedPlayerNames: [],
        uniquePlayerNames: [],
        errors: []
    };
}

function getTodayDateKey(): string {
    return new Date().toISOString().split('T')[0];
}

function getDateKeyNDaysAgo(daysAgo: number): string {
    const date = new Date();
    date.setDate(date.getDate() - daysAgo);
    return date.toISOString().split('T')[0];
}

function humanPlayers(game: GameRecord) {
    return game.players.filter(p => p.name.trim() && !p.isAI);
}

function mergePlayerNames(stats: DailyGameStats, game: GameRecord, field: 'startedPlayerNames' | 'uniquePlayerNames'): void {
    const namesSet = new Set(stats[field] ?? []);
    for (const player of humanPlayers(game)) {
        const name = player.name.trim();
        if (name) namesSet.add(name);
    }
    stats[field] = Array.from(namesSet);
}

function updatePlayerCounts(stats: DailyGameStats, game: GameRecord): void {
    const humans = humanPlayers(game);
    const aiPlayers = game.players.filter(p => p.name.trim() && p.isAI);

    stats.totalHumanPlayers += humans.length;
    stats.totalAiPlayers += aiPlayers.length;

    if (humans.length >= 2) {
        stats.gamesWithMultipleHumans++;
    }

    mergePlayerNames(stats, game, 'uniquePlayerNames');
}

export class GameStatsService {
    private kv: KVStorage;

    constructor(platform: App.Platform) {
        this.kv = new KVStorage(platform);
    }

    static create(platform: App.Platform): GameStatsService {
        return new GameStatsService(platform);
    }

    private getStatsKey(date: string): string {
        return `${STATS_KEY_PREFIX}${date}`;
    }

    private async getOrCreateStats(date: string): Promise<DailyGameStats> {
        const key = this.getStatsKey(date);
        const existing = await this.kv.get<DailyGameStats>(key);
        if (existing) return existing;
        return createEmptyStats(date);
    }

    private async saveStats(stats: DailyGameStats): Promise<void> {
        await this.kv.put(this.getStatsKey(stats.date), stats);
    }

    async recordGameCompleted(game: GameRecord): Promise<void> {
        try {
            if (!isSudokuGameRecord(game)) return;
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            stats.completedGames++;
            updatePlayerCounts(stats, game);
            await this.saveStats(stats);
        } catch (error) {
            logger.error('Error recording Sudoku Race completed stats:', error);
        }
    }

    async recordGameStarted(game?: GameRecord): Promise<void> {
        try {
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            stats.gamesStarted++;
            if (game && isSudokuGameRecord(game)) {
                mergePlayerNames(stats, game, 'startedPlayerNames');
            }
            await this.saveStats(stats);
        } catch (error) {
            logger.error('Error recording Sudoku Race game started stats:', error);
        }
    }

    async recordPlayersSeen(game: GameRecord): Promise<void> {
        try {
            if (!isSudokuGameRecord(game)) return;
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            mergePlayerNames(stats, game, 'startedPlayerNames');
            await this.saveStats(stats);
        } catch (error) {
            logger.error('Error recording Sudoku Race players seen stats:', error);
        }
    }

    async recordGameAbandoned(gameId: string): Promise<void> {
        try {
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            stats.incompleteGames++;
            await this.saveStats(stats);
            logger.debug(`Recorded abandoned Sudoku Race game for ${date}: ${gameId}`);
        } catch (error) {
            logger.error('Error recording Sudoku Race game abandoned stats:', error);
        }
    }

    async recordError(error: Error, gameId?: string): Promise<void> {
        try {
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            const statsError: StatsError = {
                timestamp: Date.now(),
                type: error.name || 'Error',
                message: error.message || String(error),
                gameId
            };
            stats.errors.push(statsError);
            await this.saveStats(stats);
        } catch (recordError) {
            logger.error('Error recording error stats:', recordError);
        }
    }

    async getDailyStats(date: string): Promise<DailyGameStats | null> {
        try {
            return await this.kv.get<DailyGameStats>(this.getStatsKey(date));
        } catch (error) {
            logger.error(`Error getting daily stats for ${date}:`, error);
            return null;
        }
    }

    async getStatsForLastNDays(n: number): Promise<DailyGameStats[]> {
        try {
            const results: DailyGameStats[] = [];
            for (let i = n - 1; i >= 0; i--) {
                const dateKey = getDateKeyNDaysAgo(i);
                const stats = await this.getDailyStats(dateKey);
                results.push(stats ?? createEmptyStats(dateKey));
            }
            return results;
        } catch (error) {
            logger.error(`Error getting stats for last ${n} days:`, error);
            return [];
        }
    }
}
