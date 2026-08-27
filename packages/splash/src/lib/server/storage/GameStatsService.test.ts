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

function createCompletedGame(winnerSlot: number, winnerIsAi: boolean): GameRecord {
    return {
        gameId: 'sp-test',
        status: 'COMPLETED',
        createdAt: Date.now(),
        lastUpdateAt: Date.now(),
        gameType: 'AI',
        players: [
            {
                slotIndex: 0,
                name: 'Alice',
                color: '#fff',
                isAI: false,
                stealVolume: winnerSlot === 0 ? 30 : 10,
                ownDrained: 1
            },
            {
                slotIndex: 1,
                name: 'Bot',
                color: '#000',
                isAI: winnerIsAi,
                stealVolume: winnerSlot === 1 ? 30 : 10,
                ownDrained: 1
            }
        ],
        gameState: {
            gameId: 'g1',
            phase: 'finished',
            winnerSlotIndices: [winnerSlot],
            players: [],
            seats: [],
            actionSeq: 1,
            tick: 0,
            settings: {
                matchMinutes: 2,
                renderMethod: 'particle',
                powerRegenPerSec: 10,
                spawnSpeed: 3,
                viscosity: 0.35,
                maxParticles: 3500,
                gridN: 80
            },
            matchStartedAt: null,
            matchEndsAt: null,
            countdownEndsAt: null,
            fluid: { soupB64: '', occupancyB64: '', particleCount: 0 },
            sfxEvents: [],
            rngSeed: 1,
            rngState: 1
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

    it('records draws when winnerSlotIndices length is not 1', async () => {
        const game = createCompletedGame(0, true);
        game.gameState!.winnerSlotIndices = [0, 1];
        await statsService.recordGameCompleted(game);

        const today = new Date().toISOString().split('T')[0];
        const stats = await statsService.getDailyStats(today);
        expect(stats?.draws).toBe(1);
    });

    it('returns empty stats for missing days in range queries', async () => {
        const stats = await statsService.getStatsForLastNDays(3);
        expect(stats).toHaveLength(3);
        expect(stats.every(s => s.gamesStarted === 0)).toBe(true);
    });
});
