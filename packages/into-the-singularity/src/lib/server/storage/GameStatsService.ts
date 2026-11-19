/**
 * Service for tracking and retrieving daily game statistics (Into the Singularity).
 */
import { KVStorage } from './KVStorage';
import type { DailyGameStats, StatsError } from './types';
import type { GameRecord } from '#lib/game/types.js';
import { logger } from 'multiplayer-framework/shared';
import {
    createEmptyStats,
    getDateKeyNDaysAgo,
    getTodayDateKey,
    mergeStartedPlayerNames,
    normalizeDailyGameStats,
    recordCompletionAnalytics,
    updatePlayerCounts
} from './gameStatsAggregation';

const STATS_KEY_PREFIX = 'its_stats:';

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
        if (!existing) {
            return createEmptyStats(date);
        }
        normalizeDailyGameStats(existing);
        return existing;
    }

    private async saveStats(stats: DailyGameStats): Promise<void> {
        const key = this.getStatsKey(stats.date);
        await this.kv.put(key, stats);
    }

    async recordGameStarted(game?: GameRecord): Promise<void> {
        try {
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            stats.gamesStarted++;
            if (game) {
                mergeStartedPlayerNames(stats, game);
            }
            await this.saveStats(stats);
        } catch (error) {
            logger.error('Error recording game started stats:', error);
        }
    }

    async recordGameCompleted(game: GameRecord): Promise<void> {
        try {
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            stats.completedGames++;
            updatePlayerCounts(stats, game);
            recordCompletionAnalytics(stats, game);
            await this.saveStats(stats);
        } catch (error) {
            logger.error('Error recording game completion stats:', error);
        }
    }

    async recordGameAbandoned(game: GameRecord): Promise<void> {
        try {
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            stats.incompleteGames++;
            updatePlayerCounts(stats, game);
            await this.saveStats(stats);
            logger.debug(`Recorded game abandoned for ${date}: ${game.gameId}`);
        } catch (error) {
            logger.error('Error recording game abandoned stats:', error);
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
            const key = this.getStatsKey(date);
            const stats = await this.kv.get<DailyGameStats>(key);
            if (stats) {
                normalizeDailyGameStats(stats);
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
                const row = stats ?? createEmptyStats(dateKey);
                normalizeDailyGameStats(row);
                results.push(row);
            }
            return results;
        } catch (error) {
            logger.error(`Error getting stats for last ${n} days:`, error);
            return [];
        }
    }
}
