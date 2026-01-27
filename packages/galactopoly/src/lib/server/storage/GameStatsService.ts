/**
 * Service for tracking and retrieving daily game statistics
 */
import { KVStorage } from './KVStorage';
import type { DailyGameStats, StatsError, GameRecord } from './types';
import { logger } from 'multiplayer-framework/shared';
import { normalizeStats, prepareStatsForStorage } from './statsHelpers';
import {
    determineEndReason,
    updatePlayerCounts,
    updateDurationStats,
    updateEndReason,
    updateWinnerStats
} from './statsAggregation';

const STATS_KEY_PREFIX = 'gp_stats:';

/**
 * Create an empty DailyGameStats object for a given date
 */
function createEmptyStats(date: string): DailyGameStats {
    return {
        date,
        completedGames: 0,
        incompleteGames: 0,
        gamesStarted: 0,
        gamesWithMultipleHumans: 0,
        totalHumanPlayers: 0,
        totalAiPlayers: 0,
        uniquePlayerNames: [],
        totalDurationMinutes: 0,
        minDurationMinutes: Infinity,
        maxDurationMinutes: 0,
        endReasons: {
            elimination: 0,
            timeLimit: 0,
            resignation: 0
        },
        winners: {
            human: 0,
            ai: 0,
            drawn: 0
        },
        errors: []
    };
}

/**
 * Get today's date in YYYY-MM-DD format
 */
function getTodayDateKey(): string {
    return new Date().toISOString().split('T')[0];
}

/**
 * Get a date key N days ago
 */
function getDateKeyNDaysAgo(daysAgo: number): string {
    const date = new Date();
    date.setDate(date.getDate() - daysAgo);
    return date.toISOString().split('T')[0];
}

/**
 * Service for tracking daily game statistics
 */
export class GameStatsService {
    private kv: KVStorage;

    constructor(platform: App.Platform) {
        this.kv = new KVStorage(platform);
    }

    /**
     * Create a GameStatsService instance
     */
    static create(platform: App.Platform): GameStatsService {
        return new GameStatsService(platform);
    }

    /**
     * Get the KV key for a specific date
     */
    private getStatsKey(date: string): string {
        return `${STATS_KEY_PREFIX}${date}`;
    }

    /**
     * Get or create stats for a specific date
     */
    private async getOrCreateStats(date: string): Promise<DailyGameStats> {
        const key = this.getStatsKey(date);
        const existing = await this.kv.get<DailyGameStats>(key);

        if (existing) {
            return normalizeStats(existing);
        }

        return createEmptyStats(date);
    }

    /**
     * Save stats for a specific date
     */
    private async saveStats(stats: DailyGameStats): Promise<void> {
        const key = this.getStatsKey(stats.date);
        const toSave = prepareStatsForStorage(stats);
        await this.kv.put(key, toSave);
    }

    /**
     * Record when a game is completed
     */
    async recordGameCompleted(game: GameRecord): Promise<void> {
        try {
            // Use the game's creation date to determine which day's stats to update
            // This ensures games are counted on the day they were created, not when they completed
            const gameDate = new Date(game.createdAt);
            const date = gameDate.toISOString().split('T')[0];
            
            logger.info(`Recording game completion for ${game.gameId} on ${date}`);
            
            if (!game.gameState) {
                logger.warn(`Game ${game.gameId} has no gameState, skipping stats recording`);
                return;
            }

            const stats = await this.getOrCreateStats(date);

            stats.completedGames++;
            logger.debug(`completedGames now: ${stats.completedGames}`);

            updatePlayerCounts(stats, game);
            
            // Calculate actual game duration in minutes
            const durationMinutes = (game.lastUpdateAt - game.createdAt) / (60 * 1000);
            updateDurationStats(stats, durationMinutes);
            
            // Determine end reason
            const endReason = determineEndReason(game);
            updateEndReason(stats, endReason);
            
            // Use the stored endResult for winner tracking
            updateWinnerStats(stats, game.gameState.endResult);

            await this.saveStats(stats);
            logger.debug(`Recorded game completion stats for ${date}`);
        } catch (error) {
            logger.error('Error recording game completion stats:', error);
        }
    }

    /**
     * Record when a game is started
     */
    async recordGameStarted(): Promise<void> {
        try {
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            stats.gamesStarted++;
            await this.saveStats(stats);
            logger.debug(`Recorded game started for ${date}`);
        } catch (error) {
            logger.error('Error recording game started stats:', error);
        }
    }

    /**
     * Record when a game is abandoned/quit
     */
    async recordGameAbandoned(gameId: string): Promise<void> {
        try {
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            stats.incompleteGames++;
            await this.saveStats(stats);
            logger.debug(`Recorded game abandoned for ${date}: ${gameId}`);
        } catch (error) {
            logger.error('Error recording game abandoned stats:', error);
        }
    }

    /**
     * Record an error that occurred
     */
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
            logger.debug(`Recorded error for ${date}`);
        } catch (recordError) {
            // Don't let error recording cause more errors
            logger.error('Error recording error stats:', recordError);
        }
    }

    /**
     * Get stats for a specific date
     */
    async getDailyStats(date: string): Promise<DailyGameStats | null> {
        try {
            const key = this.getStatsKey(date);
            const stats = await this.kv.get<DailyGameStats>(key);

            if (stats) {
                return normalizeStats(stats);
            }

            return null;
        } catch (error) {
            logger.error(`Error getting daily stats for ${date}:`, error);
            return null;
        }
    }

    /**
     * Get stats for the last N days (including today)
     * Returns an array ordered from oldest to newest
     */
    async getStatsForLastNDays(n: number): Promise<DailyGameStats[]> {
        try {
            const results: DailyGameStats[] = [];

            // Fetch stats for each day (from oldest to newest, including today)
            for (let i = n - 1; i >= 0; i--) {
                const dateKey = getDateKeyNDaysAgo(i);
                const stats = await this.getDailyStats(dateKey);

                if (stats) {
                    results.push(stats);
                } else {
                    // Include empty stats for days with no data
                    results.push(createEmptyStats(dateKey));
                }
            }

            return results;
        } catch (error) {
            logger.error(`Error getting stats for last ${n} days:`, error);
            return [];
        }
    }
}
