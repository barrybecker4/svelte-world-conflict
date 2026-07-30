import { describe, it, expect, beforeEach, vi } from 'vitest';
import { GameStatsService } from './GameStatsService';
import type { GameRecord } from './types';

function createMockKv() {
    const store = new Map<string, unknown>();
    return {
        get: vi.fn(async (key: string) => store.get(key) ?? null),
        put: vi.fn(async (key: string, value: unknown) => {
            store.set(key, value);
        }),
        delete: vi.fn(async (key: string) => {
            store.delete(key);
        }),
        list: vi.fn(async () => ({ keys: [] }))
    };
}

function createCompletedGame(winnerId: number | undefined): GameRecord {
    return {
        gameId: 'tb-test',
        status: 'COMPLETED',
        createdAt: Date.now(),
        lastUpdateAt: Date.now(),
        gameType: 'AI',
        players: [
            { slotIndex: 0, name: 'Alice', color: '#fff', isAI: false },
            { slotIndex: 1, name: 'Bot', color: '#000', isAI: true }
        ],
        gameState: {
            winnerId
        } as GameRecord['gameState']
    };
}

describe('GameStatsService', () => {
    let statsService: GameStatsService;

    beforeEach(() => {
        const kv = createMockKv();
        statsService = GameStatsService.createFromKv(kv as unknown as KVNamespace);
    });

    it('records games started', async () => {
        await statsService.recordGameStarted();
        await statsService.recordGameStarted();

        const today = new Date().toISOString().split('T')[0];
        const stats = await statsService.getDailyStats(today);
        expect(stats?.gamesStarted).toBe(2);
    });

    it('records human wins on completed games', async () => {
        await statsService.recordGameCompleted(createCompletedGame(0));

        const today = new Date().toISOString().split('T')[0];
        const stats = await statsService.getDailyStats(today);
        expect(stats?.completedGames).toBe(1);
        expect(stats?.humanWins).toBe(1);
        expect(stats?.uniquePlayerNames).toContain('Alice');
    });

    it('records draws when there is no winner', async () => {
        await statsService.recordGameCompleted(createCompletedGame(undefined));

        const today = new Date().toISOString().split('T')[0];
        const stats = await statsService.getDailyStats(today);
        expect(stats?.draws).toBe(1);
    });
});
