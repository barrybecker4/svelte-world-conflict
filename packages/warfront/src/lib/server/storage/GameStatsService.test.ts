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
        list: vi.fn(async () => ({ keys: [] })),
        _store: store
    };
}

function createCompletedGame(winnerId: number, winnerIsAi: boolean): GameRecord {
    return {
        gameId: 'wf-test',
        status: 'COMPLETED',
        createdAt: Date.now(),
        lastUpdateAt: Date.now(),
        gameType: 'AI',
        players: [
            {
                slotIndex: 0,
                teamId: 0,
                name: 'Alice',
                color: '#fff',
                isAI: false,
                eliminated: false,
                unitsBuilt: 0,
                unitsLost: 0,
                unitsKilled: 0,
                structuresBuilt: 0,
                structuresLost: 0,
                structuresKilled: 0
            },
            {
                slotIndex: 1,
                teamId: 1,
                name: 'Bot',
                color: '#000',
                isAI: winnerIsAi,
                eliminated: true,
                unitsBuilt: 0,
                unitsLost: 0,
                unitsKilled: 0,
                structuresBuilt: 0,
                structuresLost: 0,
                structuresKilled: 0
            }
        ],
        gameState: {
            gameId: 'wf-test',
            phase: 'finished',
            winnerId
        } as GameRecord['gameState']
    };
}

describe('GameStatsService', () => {
    let kv: ReturnType<typeof createMockKv>;
    let statsService: GameStatsService;

    beforeEach(() => {
        kv = createMockKv();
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
        await statsService.recordGameCompleted(createCompletedGame(0, true));

        const today = new Date().toISOString().split('T')[0];
        const stats = await statsService.getDailyStats(today);
        expect(stats?.completedGames).toBe(1);
        expect(stats?.humanWins).toBe(1);
        expect(stats?.aiWins).toBe(0);
        expect(stats?.uniquePlayerNames).toContain('Alice');
    });

    it('records ai wins on completed games', async () => {
        await statsService.recordGameCompleted(createCompletedGame(1, true));

        const today = new Date().toISOString().split('T')[0];
        const stats = await statsService.getDailyStats(today);
        expect(stats?.aiWins).toBe(1);
        expect(stats?.humanWins).toBe(0);
    });

    it('returns empty stats for missing days in range queries', async () => {
        const stats = await statsService.getStatsForLastNDays(3);
        expect(stats).toHaveLength(3);
        expect(stats.every(s => s.gamesStarted === 0)).toBe(true);
    });
});
