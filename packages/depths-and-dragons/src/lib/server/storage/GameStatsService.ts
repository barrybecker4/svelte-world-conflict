import { KVStorage } from '../KVStorage';
import type { DailyGameStats, StatsError } from './types';
import type { GameRecord } from '@dnd/game-core/types';
import { logger } from 'multiplayer-framework/shared';
import {
    createEmptyStats,
    getDateKeyNDaysAgo,
    getTodayDateKey,
    humanDisplayName,
    mergeStartedPlayerNames,
    normalizeDailyGameStats,
    seatedHumans,
    updatePlayerCounts
} from './gameStatsAggregation';

const STATS_KEY_PREFIX = 'dnd_stats:';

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
            logger.error('Error recording D&D game started stats:', error);
        }
    }

    async recordLobbyUpdate(game: GameRecord): Promise<void> {
        try {
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            mergeStartedPlayerNames(stats, game);
            await this.saveStats(stats);
        } catch (error) {
            logger.error('Error recording D&D lobby player stats:', error);
        }
    }

    /** Count seated humans when a session becomes ACTIVE (once per activation). */
    async recordGameSession(game: GameRecord): Promise<void> {
        try {
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            updatePlayerCounts(stats, game);
            await this.saveStats(stats);
        } catch (error) {
            logger.error('Error recording D&D session player stats:', error);
        }
    }

    async recordGameCompleted(game: GameRecord): Promise<void> {
        try {
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            stats.completedGames++;
            this.mergeSessionNames(stats, game);
            await this.saveStats(stats);
        } catch (error) {
            logger.error('Error recording D&D game completion stats:', error);
        }
    }

    async recordGameAbandoned(game: GameRecord): Promise<void> {
        try {
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            stats.incompleteGames++;
            this.mergeSessionNames(stats, game);
            await this.saveStats(stats);
        } catch (error) {
            logger.error('Error recording D&D game abandoned stats:', error);
        }
    }

    private mergeSessionNames(stats: DailyGameStats, game: GameRecord): void {
        const namesSet = new Set(stats.uniquePlayerNames);
        for (const player of seatedHumans(game)) {
            const name = humanDisplayName(player);
            if (name) namesSet.add(name);
        }
        stats.uniquePlayerNames = Array.from(namesSet);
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
            logger.error('Error recording D&D error stats:', recordError);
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
            logger.error(`Error getting D&D daily stats for ${date}:`, error);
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
            logger.error(`Error getting D&D stats for last ${n} days:`, error);
            return [];
        }
    }
}
