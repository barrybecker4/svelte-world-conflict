import type { GameUsageSeries, StoredDailyStats, UsageSummaryKpis } from '$lib/types';

export function gamesStartedCount(stats: StoredDailyStats | null): number {
    return stats?.gamesStarted ?? 0;
}

export function gamesCompletedCount(stats: StoredDailyStats | null): number {
    return stats?.completedGames ?? 0;
}

export function buildGameCountSeries(dayStats: Array<StoredDailyStats | null>): {
    gamesStarted: number[];
    gamesCompleted: number[];
} {
    return {
        gamesStarted: dayStats.map(gamesStartedCount),
        gamesCompleted: dayStats.map(gamesCompletedCount)
    };
}

export function computeUsageSummary(
    games: Array<
        Pick<GameUsageSeries, 'gamesStarted' | 'gamesCompleted' | 'playerNames' | 'errorCounts'> & {
            totalGamesStarted: number;
            totalCompleted: number;
        }
    >,
    dayCount: number
): UsageSummaryKpis {
    let totalGamesStarted = 0;
    let totalGamesCompleted = 0;
    let totalErrors = 0;
    let uniquePlayerDays = 0;

    for (let dayIndex = 0; dayIndex < dayCount; dayIndex++) {
        const namesToday = new Set<string>();

        for (const game of games) {
            totalErrors += game.errorCounts[dayIndex] ?? 0;

            for (const name of game.playerNames[dayIndex] ?? []) {
                namesToday.add(name);
            }
        }
        uniquePlayerDays += namesToday.size;
    }

    for (const game of games) {
        totalGamesStarted += game.totalGamesStarted;
        totalGamesCompleted += game.totalCompleted;
    }

    return {
        totalGamesStarted,
        totalGamesCompleted,
        completionRate:
            totalGamesStarted > 0 ? Math.round((totalGamesCompleted / totalGamesStarted) * 100) : 0,
        uniquePlayerDays,
        totalErrors
    };
}
