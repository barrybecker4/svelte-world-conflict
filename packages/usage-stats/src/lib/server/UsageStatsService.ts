import { KVStorageAdapter } from 'multiplayer-framework/server';
import { logger } from 'multiplayer-framework/shared';
import { GAME_STATS_CONFIG, type GameStatsConfigEntry } from './gameStatsConfig';
import { buildErrorSeriesByType } from './errorSeries';
import type { GameUsageSeries, StoredDailyStats, UsageStatsResponse, UsageSummaryKpis } from '$lib/types';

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

function gamesPlayedCount(stats: StoredDailyStats | null): number {
    if (!stats) {
        return 0;
    }
    return (stats.completedGames ?? 0) + (stats.incompleteGames ?? 0);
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

    let totalGamesStarted = 0;
    let totalCompleted = 0;
    for (const stats of dayStats) {
        totalGamesStarted += stats?.gamesStarted ?? 0;
        totalCompleted += stats?.completedGames ?? 0;
    }

    const { errorCounts, errorsByType } = buildErrorSeriesByType(dayStats);

    return {
        id: game.id,
        label: game.label,
        color: game.color,
        gamesPlayed: dayStats.map(gamesPlayedCount),
        playerNames: dayStats.map(stats => extractPlayerNames(stats, game.mergeStartedNames)),
        errorCounts,
        errorsByType,
        totalGamesStarted,
        totalCompleted
    };
}

function computeSummary(
    games: Array<GameUsageSeries & { totalGamesStarted: number; totalCompleted: number }>,
    dayCount: number
): UsageSummaryKpis {
    let totalGamesPlayed = 0;
    let totalGamesStarted = 0;
    let totalCompleted = 0;
    let totalErrors = 0;
    let uniquePlayerDays = 0;

    for (let dayIndex = 0; dayIndex < dayCount; dayIndex++) {
        const namesToday = new Set<string>();

        for (const game of games) {
            totalGamesPlayed += game.gamesPlayed[dayIndex] ?? 0;
            totalErrors += game.errorCounts[dayIndex] ?? 0;

            for (const name of game.playerNames[dayIndex] ?? []) {
                namesToday.add(name);
            }
        }
        uniquePlayerDays += namesToday.size;
    }

    for (const game of games) {
        totalGamesStarted += game.totalGamesStarted;
        totalCompleted += game.totalCompleted;
    }

    return {
        totalGamesPlayed,
        totalGamesStarted,
        completionRate: totalGamesStarted > 0 ? Math.round((totalCompleted / totalGamesStarted) * 100) : 0,
        uniquePlayerDays,
        totalErrors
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
                summary: computeSummary(gameResults, dates.length)
            };
        } catch (error) {
            logger.error('Error aggregating usage stats:', error);
            throw error;
        }
    }
}
