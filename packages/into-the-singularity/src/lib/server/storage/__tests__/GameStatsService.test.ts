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
