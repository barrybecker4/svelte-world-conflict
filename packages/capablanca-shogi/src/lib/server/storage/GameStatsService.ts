import { KVStorage } from '../KVStorage';
import type { GameRecord } from '$lib/game/types';
import { logger } from 'multiplayer-framework/shared';

const STATS_KEY_PREFIX = 'csc_stats:';

export interface DailyGameStats {
    date: string;
    completedGames: number;
    gamesStarted: number;
    whiteWins: number;
    blackWins: number;
    draws: number;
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
        uniquePlayerNames: []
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

            const namesSet = new Set(stats.uniquePlayerNames);
            for (const player of game.players) {
                if (!player.isAI && player.name?.trim()) {
                    namesSet.add(player.name.trim());
                }
            }
            stats.uniquePlayerNames = Array.from(namesSet);
            await this.saveStats(stats);
        } catch (error) {
            logger.error('Error recording CSC game completion stats:', error);
        }
    }

    async recordGameStarted(): Promise<void> {
        try {
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            stats.gamesStarted++;
            await this.saveStats(stats);
        } catch (error) {
            logger.error('Error recording CSC game started stats:', error);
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
