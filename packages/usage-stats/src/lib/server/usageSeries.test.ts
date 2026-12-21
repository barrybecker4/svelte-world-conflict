import { describe, expect, it } from 'vitest';
import { buildGameCountSeries, computeUsageSummary, gamesCompletedCount, gamesStartedCount } from './usageSeries';

describe('usageSeries', () => {
    it('gamesStartedCount / gamesCompletedCount default missing fields to 0', () => {
        expect(gamesStartedCount(null)).toBe(0);
        expect(gamesCompletedCount(null)).toBe(0);
        expect(gamesStartedCount({})).toBe(0);
        expect(gamesCompletedCount({})).toBe(0);
        expect(gamesStartedCount({ gamesStarted: 3 })).toBe(3);
        expect(gamesCompletedCount({ completedGames: 2 })).toBe(2);
        expect(gamesStartedCount({ started: 4 })).toBe(4);
        expect(gamesCompletedCount({ completed: 5 })).toBe(5);
    });

    it('buildGameCountSeries maps daily started and completed separately', () => {
        const series = buildGameCountSeries([
            { gamesStarted: 5, completedGames: 2, incompleteGames: 1 },
            null,
            { gamesStarted: 1, completedGames: 0 }
        ]);

        expect(series.gamesStarted).toEqual([5, 0, 1]);
        expect(series.gamesCompleted).toEqual([2, 0, 0]);
    });

    it('computeUsageSummary totals started/completed and completion rate', () => {
        const summary = computeUsageSummary(
            [
                {
                    gamesStarted: [2, 1],
                    gamesCompleted: [1, 0],
                    playerNames: [['Alice'], ['Bob']],
                    registeredUserCounts: [1, 0],
                    errorCounts: [0, 1],
                    totalGamesStarted: 3,
                    totalCompleted: 1
                },
                {
                    gamesStarted: [4, 0],
                    gamesCompleted: [3, 0],
                    playerNames: [['Alice', 'Carol'], []],
                    registeredUserCounts: [2, 0],
                    errorCounts: [2, 0],
                    totalGamesStarted: 4,
                    totalCompleted: 3
                }
            ],
            2
        );

        expect(summary.totalGamesStarted).toBe(7);
        expect(summary.totalGamesCompleted).toBe(4);
        expect(summary.completionRate).toBe(57);
        expect(summary.uniquePlayerDays).toBe(3);
        expect(summary.registeredUserDays).toBe(3);
        expect(summary.totalErrors).toBe(3);
    });

    it('computeUsageSummary completion rate is 0 when nothing started', () => {
        const summary = computeUsageSummary(
            [
                {
                    gamesStarted: [0],
                    gamesCompleted: [0],
                    playerNames: [[]],
                    registeredUserCounts: [0],
                    errorCounts: [0],
                    totalGamesStarted: 0,
                    totalCompleted: 0
                }
            ],
            1
        );

        expect(summary.completionRate).toBe(0);
        expect(summary.registeredUserDays).toBe(0);
    });
});
