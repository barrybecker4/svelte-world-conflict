import { KVStorageAdapter } from 'multiplayer-framework/server';
import { logger } from 'multiplayer-framework/shared';
import { GAME_STATS_CONFIG, type GameStatsConfigEntry } from './gameStatsConfig';
import { buildErrorSeriesByType } from './errorSeries';
import { buildGameCountSeries, computeUsageSummary } from './usageSeries';
import type { GameUsageSeries, StoredDailyStats, UsageStatsResponse } from '#lib/types.js';

function getDateKeyNDaysAgo(daysAgo: number): string {
    const date = new Date();
    date.setDate(date.getDate() - daysAgo);
    return date.toISOString().split('T')[0];
}

function getDateRange(days: number): string[] {
    const dates: string[] = [];
    for (let i = days - 1; i >= 0; i--) {
        dates.push(getDateKeyNDaysAgo(i));
    }
    return dates;
}

function formatDateLabel(isoDate: string): string {
    const date = new Date(isoDate);
    return `${date.getMonth() + 1}/${date.getDate()}`;
}

function extractPlayerNames(stats: StoredDailyStats | null, mergeStartedNames: boolean): string[] {
    if (!stats) {
        return [];
    }

    if (mergeStartedNames) {
        const started = stats.startedPlayerNames ?? [];
        const fromSessions = stats.uniquePlayerNames ?? [];
        return Array.from(new Set([...started, ...fromSessions])).sort((a, b) => a.localeCompare(b));
    }

    return stats.uniquePlayerNames ?? [];
}

function extractRegisteredDisplayNames(stats: StoredDailyStats | null): string[] {
    if (!stats?.uniqueRegisteredDisplayNames?.length) {
        return [];
    }
    return [...stats.uniqueRegisteredDisplayNames].sort((a, b) => a.localeCompare(b));
}

function registeredUserCount(stats: StoredDailyStats | null): number {
    return stats?.uniqueRegisteredUserIds?.length ?? 0;
}

async function fetchGameSeries(
    platform: App.Platform,
    game: GameStatsConfigEntry,
    dates: string[]
): Promise<GameUsageSeries & { totalGamesStarted: number; totalCompleted: number }> {
    const kv = platform?.env?.[game.kvBinding];
    const adapter = new KVStorageAdapter(kv, game.kvBinding);

    const dayStats = await Promise.all(
        dates.map(async date => {
            const key = `${game.statsPrefix}${date}`;
            return adapter.get<StoredDailyStats>(key);
        })
    );

    const { gamesStarted, gamesCompleted } = buildGameCountSeries(dayStats);

    let totalGamesStarted = 0;
    let totalCompleted = 0;
    for (const count of gamesStarted) {
        totalGamesStarted += count;
    }
    for (const count of gamesCompleted) {
        totalCompleted += count;
    }

    const { errorCounts, errorsByType } = buildErrorSeriesByType(dayStats);

    return {
        id: game.id,
        label: game.label,
        color: game.color,
        gamesStarted,
        gamesCompleted,
        playerNames: dayStats.map(stats => extractPlayerNames(stats, game.mergeStartedNames)),
        registeredDisplayNames: dayStats.map(extractRegisteredDisplayNames),
        registeredUserCounts: dayStats.map(registeredUserCount),
        errorCounts,
        errorsByType,
        totalGamesStarted,
        totalCompleted
    };
}

export class UsageStatsService {
    private platform: App.Platform;

    constructor(platform: App.Platform) {
        this.platform = platform;
    }

    static create(platform: App.Platform): UsageStatsService {
        return new UsageStatsService(platform);
    }

    async getUsageStats(days: number): Promise<UsageStatsResponse> {
        const dates = getDateRange(days);
        const dateLabels = dates.map(formatDateLabel);

        try {
            const gameResults = await Promise.all(
                GAME_STATS_CONFIG.map(game => fetchGameSeries(this.platform, game, dates))
            );

            const games: GameUsageSeries[] = gameResults.map(
                ({ totalGamesStarted: _s, totalCompleted: _c, ...series }) => series
            );

            return {
                days,
                dates,
                dateLabels,
                games,
                summary: computeUsageSummary(gameResults, dates.length)
            };
        } catch (error) {
            logger.error('Error aggregating usage stats:', error);
            throw error;
        }
    }
}
