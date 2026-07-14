import { describe, expect, it, vi } from 'vitest';
import {
    applyCompletionPlayerStats,
    createDailyGameStatsService,
    mergeHumanPlayerNames
} from './dailyGameStatsService';
import type { CacheStorage } from './cacheStorage';

type Stats = {
    date: string;
    completedGames: number;
    incompleteGames: number;
    gamesStarted: number;
    gamesWithMultipleHumans: number;
    totalHumanPlayers: number;
    totalAiPlayers: number;
    startedPlayerNames: string[];
    uniquePlayerNames: string[];
    errors: Array<{ timestamp: number; type: string; message: string; gameId?: string }>;
    wordsFoundSum: number;
};

function createMemoryStorage(): CacheStorage & { data: Map<string, unknown> } {
    const data = new Map<string, unknown>();
    return {
        data,
        async get<T>(key: string) {
            return (data.get(key) as T) ?? null;
        },
        async put(key: string, value: unknown) {
            data.set(key, value);
        },
        async delete(key: string) {
            data.delete(key);
        }
    };
}

describe('createDailyGameStatsService', () => {
    it('records start, complete, abandon, and error lifecycle', async () => {
        const storage = createMemoryStorage();
        const service = createDailyGameStatsService<
            Stats,
            { players: Array<{ name: string; isAI?: boolean }>; words: number }
        >({
            keyPrefix: 'test_stats:',
            storage,
            createEmptyStats: date => ({
                date,
                completedGames: 0,
                incompleteGames: 0,
                gamesStarted: 0,
                gamesWithMultipleHumans: 0,
                totalHumanPlayers: 0,
                totalAiPlayers: 0,
                startedPlayerNames: [],
                uniquePlayerNames: [],
                errors: [],
                wordsFoundSum: 0
            }),
            normalizeStats: stats => {
                stats.wordsFoundSum ??= 0;
            },
            onGameStarted: (stats, game) => {
                stats.gamesStarted++;
                mergeHumanPlayerNames(stats, game, 'startedPlayerNames');
            },
            onGameCompleted: (stats, game) => {
                stats.completedGames++;
                applyCompletionPlayerStats(stats, game);
                stats.wordsFoundSum += game.words;
            }
        });

        const game = {
            players: [
                { name: 'A' },
                { name: 'B' },
                { name: 'Bot', isAI: true }
            ],
            words: 3
        };

        await service.recordGameStarted(game);
        await service.recordGameCompleted(game);
        await service.recordGameAbandoned('g1');
        await service.recordError(new Error('boom'), 'g1');

        const today = new Date().toISOString().split('T')[0];
        const stats = await service.getDailyStats(today);
        expect(stats?.gamesStarted).toBe(1);
        expect(stats?.completedGames).toBe(1);
        expect(stats?.incompleteGames).toBe(1);
        expect(stats?.gamesWithMultipleHumans).toBe(1);
        expect(stats?.totalHumanPlayers).toBe(2);
        expect(stats?.totalAiPlayers).toBe(1);
        expect(stats?.wordsFoundSum).toBe(3);
        expect(stats?.startedPlayerNames).toEqual(['A', 'B']);
        expect(stats?.errors.length).toBe(2);
    });

    it('rejects non-matching records when isGameRecord is set', async () => {
        const storage = createMemoryStorage();
        const onStarted = vi.fn();
        const service = createDailyGameStatsService<Stats, { ok: true }>({
            keyPrefix: 'x:',
            storage,
            createEmptyStats: date =>
                ({
                    date,
                    completedGames: 0,
                    incompleteGames: 0,
                    gamesStarted: 0,
                    gamesWithMultipleHumans: 0,
                    totalHumanPlayers: 0,
                    totalAiPlayers: 0,
                    startedPlayerNames: [],
                    uniquePlayerNames: [],
                    errors: [],
                    wordsFoundSum: 0
                }) as Stats,
            isGameRecord: (g): g is { ok: true } =>
                typeof g === 'object' && g !== null && (g as { ok?: boolean }).ok === true,
            onGameStarted: onStarted
        });

        await service.recordGameStarted({ ok: false } as unknown as { ok: true });
        expect(onStarted).not.toHaveBeenCalled();
    });
});
