import { KVStorage } from './KVStorage';
import type { GameRecord } from './types';
import type { DailyGameStats } from './dailyStats';
import { createEmptyDailyStats } from './dailyStats';
import { recordCompletedGameStats } from './statsOutcomes';
import { logger } from 'multiplayer-framework/shared';
import type { KVNamespace } from 'multiplayer-framework/server';

export type { DailyGameStats } from './dailyStats';

const STATS_KEY_PREFIX = 'splash_stats:';

function getTodayDateKey(): string {
    return new Date().toISOString().split('T')[0]!;
}

function getDateKeyNDaysAgo(daysAgo: number): string {
    const date = new Date();
    const utcMs = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - daysAgo);
    return new Date(utcMs).toISOString().split('T')[0]!;
}

export class GameStatsService {
    private kv: KVStorage;

    constructor(kv: KVStorage) {
        this.kv = kv;
    }

    static create(platform: App.Platform): GameStatsService {
        return new GameStatsService(new KVStorage(platform));
    }

    static createFromKv(kv: KVNamespace): GameStatsService {
        return new GameStatsService(KVStorage.fromNamespace(kv));
    }

    private getStatsKey(date: string): string {
        return `${STATS_KEY_PREFIX}${date}`;
    }

    private async getOrCreateStats(date: string): Promise<DailyGameStats> {
        const existing = await this.kv.get<DailyGameStats>(this.getStatsKey(date));
        if (existing) {
            existing.humanWins ??= 0;
            existing.aiWins ??= 0;
            existing.draws ??= 0;
            existing.uniquePlayerNames ??= [];
            return existing;
        }
        return createEmptyDailyStats(date);
    }

    private async saveStats(stats: DailyGameStats): Promise<void> {
        await this.kv.put(this.getStatsKey(stats.date), stats);
    }

    async recordGameStarted(): Promise<void> {
        try {
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            stats.gamesStarted++;
            await this.saveStats(stats);
        } catch (error) {
            logger.error('Error recording Splash game started stats:', error);
        }
    }

    async recordGameCompleted(game: GameRecord): Promise<void> {
        try {
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            recordCompletedGameStats(stats, game);
            await this.saveStats(stats);
        } catch (error) {
            logger.error('Error recording Splash game completion stats:', error);
        }
    }

    async getDailyStats(date: string): Promise<DailyGameStats | null> {
        try {
            return await this.kv.get<DailyGameStats>(this.getStatsKey(date));
        } catch (error) {
            logger.error(`Error getting Splash daily stats for ${date}:`, error);
            return null;
        }
    }

    async getStatsForLastNDays(n: number): Promise<DailyGameStats[]> {
        try {
            const results: DailyGameStats[] = [];
            for (let i = n - 1; i >= 0; i--) {
                const dateKey = getDateKeyNDaysAgo(i);
                const stats = await this.getDailyStats(dateKey);
                results.push(stats ?? createEmptyDailyStats(dateKey));
            }
            return results;
        } catch (error) {
            logger.error(`Error getting Splash stats for last ${n} days:`, error);
            return [];
        }
    }
}
