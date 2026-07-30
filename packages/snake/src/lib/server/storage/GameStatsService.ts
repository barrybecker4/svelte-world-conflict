import { KVStorage } from './KVStorage';
import type { GameRecord } from './types';
import { logger } from 'multiplayer-framework/shared';

const STATS_KEY_PREFIX = 'sn_stats:';

export interface DailyGameStats {
    date: string;
    completedGames: number;
    gamesStarted: number;
    humanWins: number;
    aiWins: number;
    draws: number;
    uniquePlayerNames: string[];
}

function createEmptyStats(date: string): DailyGameStats {
    return {
        date,
        completedGames: 0,
        gamesStarted: 0,
        humanWins: 0,
        aiWins: 0,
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

function addUniqueHumanNames(stats: DailyGameStats, game: GameRecord): void {
    const namesSet = new Set(stats.uniquePlayerNames);
    for (const player of game.players) {
        if (!player.isAI && player.name?.trim()) {
            namesSet.add(player.name.trim());
        }
    }
    stats.uniquePlayerNames = Array.from(namesSet);
}

function recordWinnerOutcome(stats: DailyGameStats, game: GameRecord): void {
    const winnerIds = game.gameState?.matchWinnerIds ?? [];
    if (winnerIds.length === 0) {
        stats.draws++;
        return;
    }

    const winners = winnerIds
        .map(id => game.players.find(p => p.slotIndex === id))
        .filter((p): p is NonNullable<typeof p> => !!p);

    if (winners.length === 0) {
        stats.draws++;
        return;
    }

    if (winners.some(p => !p.isAI)) {
        stats.humanWins++;
    } else {
        stats.aiWins++;
    }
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
        return new GameStatsService(new KVStorage({ env: { SNAKE_KV: kv } } as unknown as App.Platform));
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
            return existing;
        }
        return createEmptyStats(date);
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
            logger.error('Error recording Snake game started stats:', error);
        }
    }

    async recordGameCompleted(game: GameRecord): Promise<void> {
        try {
            const date = getTodayDateKey();
            const stats = await this.getOrCreateStats(date);
            stats.completedGames++;
            recordWinnerOutcome(stats, game);
            addUniqueHumanNames(stats, game);
            await this.saveStats(stats);
        } catch (error) {
            logger.error('Error recording Snake game completion stats:', error);
        }
    }

    async getDailyStats(date: string): Promise<DailyGameStats | null> {
        try {
            return await this.kv.get<DailyGameStats>(this.getStatsKey(date));
        } catch (error) {
            logger.error(`Error getting Snake daily stats for ${date}:`, error);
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
            logger.error(`Error getting Snake stats for last ${n} days:`, error);
            return [];
        }
    }
}
