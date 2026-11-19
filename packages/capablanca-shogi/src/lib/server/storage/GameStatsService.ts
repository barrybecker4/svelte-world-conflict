import { KVStorage } from '../KVStorage';
import type { GameRecord } from '#lib/game/types.js';
import { logger } from 'multiplayer-framework/shared';

const STATS_KEY_PREFIX = 'csc_stats:';

export interface DailyGameStats {
    date: string;
    completedGames: number;
    gamesStarted: number;
    whiteWins: number;
    blackWins: number;
    draws: number;
    /** Human names from games that became ACTIVE (including unfinished). */
    startedPlayerNames: string[];
    /** Human names from games that completed. */
    uniquePlayerNames: string[];
}

function createEmptyStats(date: string): DailyGameStats {
    return {
        date,
        completedGames: 0,
        gamesStarted: 0,
        whiteWins: 0,
        blackWins: 0,
        draws: 0,
        startedPlayerNames: [],
        uniquePlayerNames: []
    };
}

function mergeHumanPlayerNames(
    stats: DailyGameStats,
    game: GameRecord,
    field: 'startedPlayerNames' | 'uniquePlayerNames'
): void {
    const namesSet = new Set(stats[field] ?? []);
    for (const player of game.players) {
        if (!player.isAI && player.name?.trim()) {
            namesSet.add(player.name.trim());
        }
    }
    stats[field] = Array.from(namesSet);
}

function getTodayDateKey(): string {
    return new Date().toISOString().split('T')[0];
}

function getDateKeyNDaysAgo(daysAgo: number): string {
    const date = new Date();
    date.setDate(date.getDate() - daysAgo);
    return date.toISOString().split('T')[0];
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
        const existing = await this.kv.get<DailyGameStats>(this.getStatsKey(date));
        if (existing) {
            existing.whiteWins ??= 0;
            existing.blackWins ??= 0;
            existing.draws ??= 0;
            existing.startedPlayerNames ??= [];
            existing.uniquePlayerNames ??= [];
            return existing;
        }
        return createEmptyStats(date);
    }

    private async saveStats(stats: DailyGameStats): Promise<void> {
        await this.kv.put(this.getStatsKey(stats.date), stats);
    }

    async recordGameCompleted(game: GameRecord): Promise<void> {
        try {
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            stats.completedGames++;

            const winner = game.gameState?.winner;
            if (winner === 0) stats.whiteWins++;
            else if (winner === 1) stats.blackWins++;
            else stats.draws++;

            mergeHumanPlayerNames(stats, game, 'uniquePlayerNames');
            await this.saveStats(stats);
        } catch (error) {
            logger.error('Error recording CSC game completion stats:', error);
        }
    }

    async recordGameStarted(game?: GameRecord): Promise<void> {
        try {
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            stats.gamesStarted++;
            if (game) {
                mergeHumanPlayerNames(stats, game, 'startedPlayerNames');
            }
            await this.saveStats(stats);
        } catch (error) {
            logger.error('Error recording CSC game started stats:', error);
        }
    }

    async getDailyStats(date: string): Promise<DailyGameStats | null> {
        try {
            const stats = await this.kv.get<DailyGameStats>(this.getStatsKey(date));
            if (stats) {
                stats.whiteWins ??= 0;
                stats.blackWins ??= 0;
                stats.draws ??= 0;
                stats.startedPlayerNames ??= [];
                stats.uniquePlayerNames ??= [];
            }
            return stats;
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
