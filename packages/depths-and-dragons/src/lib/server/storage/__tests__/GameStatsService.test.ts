import { describe, it, expect, beforeEach, vi } from 'vitest';
import { GameStatsService } from '../GameStatsService';
import type { GameRecord } from '@dnd/game-core/types';

const mockKVData = new Map<string, unknown>();

vi.mock('../KVStorage', () => ({
    KVStorage: class {
        get = vi.fn(async (key: string) => mockKVData.get(key) ?? null);
        put = vi.fn(async (key: string, value: unknown) => {
            mockKVData.set(key, value);
        });
        delete = vi.fn(async (key: string) => {
            mockKVData.delete(key);
        });
        list = vi.fn(async () => []);
    }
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
        DND_KV: {}
    }
} as unknown as App.Platform;

function minimalGame(names: string[], status: GameRecord['status'] = 'ACTIVE'): GameRecord {
    return {
        gameId: 'dnd-test-1',
        status,
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: names.map((name, slotIndex) => ({
            slotIndex,
            name,
            color: '#fff'
        })),
        dnd: { scenarioId: 'test', sheets: {}, log: { compressedSummary: '', recentEvents: [] }, chatTail: [] },
        createdAt: Date.now()
    };
}

describe('GameStatsService', () => {
    let statsService: GameStatsService;

    beforeEach(() => {
        mockKVData.clear();
        statsService = GameStatsService.create(mockPlatform);
    });

    it('records games started and lobby names', async () => {
        await statsService.recordGameStarted(minimalGame(['Aria'], 'PENDING'));

        const todayKey = new Date().toISOString().split('T')[0];
        const stats = await statsService.getDailyStats(todayKey);
        expect(stats?.gamesStarted).toBe(1);
        expect(stats?.startedPlayerNames).toEqual(['Aria']);
    });

    it('records player counts when a session becomes active', async () => {
        const game = minimalGame(['Aria', 'Borin']);
        await statsService.recordGameSession(game);

        const todayKey = new Date().toISOString().split('T')[0];
        const stats = await statsService.getDailyStats(todayKey);
        expect(stats?.totalHumanPlayers).toBe(2);
        expect(stats?.gamesWithMultipleHumans).toBe(1);
        expect(stats?.uniquePlayerNames).toEqual(['Aria', 'Borin']);
    });

    it('merges who played across started and session names', async () => {
        const game = minimalGame(['Aria']);
        await statsService.recordGameStarted(game);
        await statsService.recordGameSession(minimalGame(['Aria', 'Carol']));

        const todayKey = new Date().toISOString().split('T')[0];
        const stats = await statsService.getDailyStats(todayKey);
        expect(stats?.startedPlayerNames).toEqual(['Aria']);
        expect(stats?.uniquePlayerNames).toEqual(['Aria', 'Carol']);
    });

    it('records completed and abandoned games', async () => {
        const game = minimalGame(['Aria', 'Borin']);
        await statsService.recordGameCompleted(game);
        await statsService.recordGameAbandoned(game);

        const todayKey = new Date().toISOString().split('T')[0];
        const stats = await statsService.getDailyStats(todayKey);
        expect(stats?.completedGames).toBe(1);
        expect(stats?.incompleteGames).toBe(1);
        expect(stats?.uniquePlayerNames).toEqual(['Aria', 'Borin']);
    });

    it('records errors and returns stats for last N days', async () => {
        await statsService.recordError(new Error('boom'), 'dnd-err');
        const rows = await statsService.getStatsForLastNDays(2);
        expect(rows).toHaveLength(2);
        const todayKey = new Date().toISOString().split('T')[0];
        const today = rows.find((r) => r.date === todayKey);
        expect(today?.errors).toHaveLength(1);
        expect(today?.errors[0]?.message).toBe('boom');
    });
});
