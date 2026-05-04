import { describe, it, expect, beforeEach, vi } from 'vitest';
import { GameStatsService } from '../GameStatsService';
import type { GameRecord, PlayerRecord, GameState } from '$lib/game/types';

const mockKVData = new Map<string, unknown>();

vi.mock('../KVStorage', () => ({
    KVStorage: vi.fn().mockImplementation(() => ({
        get: vi.fn(async (key: string) => mockKVData.get(key) ?? null),
        put: vi.fn(async (key: string, value: unknown) => {
            mockKVData.set(key, value);
        }),
        delete: vi.fn(async (key: string) => {
            mockKVData.delete(key);
        }),
        list: vi.fn(async () => ({ keys: [] }))
    }))
}));

vi.mock('multiplayer-framework/shared', () => ({
    logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn()
    }
}));

const mockPlatform = {
    env: {
        INTO_THE_SINGULARITY_KV: {}
    }
} as unknown as App.Platform;

function human(name: string): PlayerRecord {
    return {
        playerId: `p-${name}`,
        name,
        isAI: false,
        joinedAt: Date.now()
    };
}

function ai(name: string): PlayerRecord {
    return {
        playerId: `ai-${name}`,
        name,
        isAI: true,
        joinedAt: Date.now()
    };
}

function minimalGameRecord(players: PlayerRecord[], gameState: GameState | null = null): GameRecord {
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        players,
        gameState,
        createdAt: Date.now(),
        lastUpdateAt: Date.now()
    };
}

describe('GameStatsService', () => {
    let statsService: GameStatsService;

    beforeEach(() => {
        mockKVData.clear();
        statsService = GameStatsService.create(mockPlatform);
    });

    describe('recordGameStarted', () => {
        it('increments gamesStarted without game', async () => {
            await statsService.recordGameStarted();

            const todayKey = new Date().toISOString().split('T')[0];
            const stats = await statsService.getDailyStats(todayKey);
            expect(stats?.gamesStarted).toBe(1);
            expect(stats?.startedPlayerNames).toEqual([]);
        });

        it('records human startedPlayerNames and skips AI', async () => {
            const game = minimalGameRecord([human('Alice'), ai('Bot')]);
            await statsService.recordGameStarted(game);

            const todayKey = new Date().toISOString().split('T')[0];
            const stats = await statsService.getDailyStats(todayKey);
            expect(stats?.gamesStarted).toBe(1);
            expect(stats?.startedPlayerNames).toEqual(['Alice']);
        });

        it('dedupes names across multiple starts', async () => {
            await statsService.recordGameStarted(minimalGameRecord([human('Bob')]));
            await statsService.recordGameStarted(minimalGameRecord([human('Bob')]));

            const todayKey = new Date().toISOString().split('T')[0];
            const stats = await statsService.getDailyStats(todayKey);
            expect(stats?.gamesStarted).toBe(2);
            expect(stats?.startedPlayerNames).toEqual(['Bob']);
        });
    });

    describe('recordGameCompleted + started names', () => {
        it('dedupes between startedPlayerNames and uniquePlayerNames', async () => {
            const game = minimalGameRecord([human('Carol')]);
            await statsService.recordGameStarted(game);
            await statsService.recordGameCompleted(game);

            const todayKey = new Date().toISOString().split('T')[0];
            const stats = await statsService.getDailyStats(todayKey);
            expect(stats?.startedPlayerNames).toEqual(['Carol']);
            expect(stats?.uniquePlayerNames).toEqual(['Carol']);
        });
    });

    describe('recordGameCompleted analytics', () => {
        it('records end year and end-reason bucket', async () => {
            const state = {
                currentDate: new Date('2055-08-20'),
                macro: {}
            } as unknown as GameState;
            const game = minimalGameRecord([human('Dan')], state);
            game.status = 'COMPLETED';
            game.endReason = 'last_standing';

            await statsService.recordGameCompleted(game);

            const todayKey = new Date().toISOString().split('T')[0];
            const stats = await statsService.getDailyStats(todayKey);
            expect(stats?.completedEndYearSum).toBe(2055);
            expect(stats?.completedEndYearCount).toBe(1);
            expect(stats?.singularityYearSum).toBe(0);
            expect(stats?.singularityCompletedCount).toBe(0);
            expect(stats?.endedLastStanding).toBe(1);
            expect(stats?.endedSingularity).toBe(0);
        });

        it('records singularity and Bitcoin Standard years when applicable', async () => {
            const state = {
                currentDate: new Date(2100, 0, 15),
                macro: {
                    bitcoinStandardTransitionDate: new Date(2038, 6, 1)
                }
            } as unknown as GameState;
            const game = minimalGameRecord([human('Eve')], state);
            game.status = 'COMPLETED';
            game.endReason = 'singularity';

            await statsService.recordGameCompleted(game);

            const todayKey = new Date().toISOString().split('T')[0];
            const stats = await statsService.getDailyStats(todayKey);
            expect(stats?.completedEndYearSum).toBe(2100);
            expect(stats?.singularityYearSum).toBe(2100);
            expect(stats?.singularityCompletedCount).toBe(1);
            expect(stats?.bitcoinStandardYearSum).toBe(2038);
            expect(stats?.bitcoinStandardReachedCount).toBe(1);
            expect(stats?.endedSingularity).toBe(1);
        });

        it('records Bitcoin Standard year for non-singularity end when transition occurred', async () => {
            const state = {
                currentDate: new Date('2062-12-01'),
                macro: {
                    bitcoinStandardTransitionDate: new Date(2040, 5, 10)
                }
            } as unknown as GameState;
            const game = minimalGameRecord([human('Finn')], state);
            game.status = 'COMPLETED';
            game.endReason = 'end_year';

            await statsService.recordGameCompleted(game);

            const todayKey = new Date().toISOString().split('T')[0];
            const stats = await statsService.getDailyStats(todayKey);
            expect(stats?.completedEndYearSum).toBe(2062);
            expect(stats?.singularityCompletedCount).toBe(0);
            expect(stats?.bitcoinStandardYearSum).toBe(2040);
            expect(stats?.bitcoinStandardReachedCount).toBe(1);
            expect(stats?.endedEndYear).toBe(1);
        });
    });

    describe('legacy KV stats without startedPlayerNames', () => {
        it('normalizes missing startedPlayerNames on first read', async () => {
            const todayKey = new Date().toISOString().split('T')[0];
            const key = `its_stats:${todayKey}`;
            mockKVData.set(key, {
                date: todayKey,
                completedGames: 0,
                incompleteGames: 0,
                gamesStarted: 0,
                gamesWithMultipleHumans: 0,
                totalHumanPlayers: 0,
                totalAiPlayers: 0,
                uniquePlayerNames: ['Legacy'],
                errors: []
            });

            await statsService.recordGameStarted();

            const stats = await statsService.getDailyStats(todayKey);
            expect(stats?.startedPlayerNames).toEqual([]);
            expect(stats?.uniquePlayerNames).toEqual(['Legacy']);
        });
    });
});
