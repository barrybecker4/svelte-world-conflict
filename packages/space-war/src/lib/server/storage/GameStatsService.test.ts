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
        gameId: 'sw-test',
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
                kills: winnerId === 0 ? 3 : 1,
                deaths: 1
            },
            {
                slotIndex: 1,
                name: 'Bot',
                color: '#000',
                isAI: winnerIsAi,
                kills: winnerId === 1 ? 3 : 1,
                deaths: 1
            }
        ],
        gameState: {
            gameId: 'sw-test',
            phase: 'finished',
            winnerId,
            players: [],
            ships: {},
            planets: [],
            photons: [],
            explosions: [],
            actionSeq: 1,
            matchTicksRemaining: 0,
            countdownTicksRemaining: 0,
            tick: 0,
            nextPhotonId: 0,
            nextExplosionId: 0,
            rngSeed: 'seed',
            rngState: 1,
            worldWidth: 800,
            worldHeight: 600,
            gameplaySettings: {
                planetCount: 4,
                worldWidth: 800,
                worldHeight: 600,
                gravityMultiplier: 1,
                phaserRange: 100,
                shipMaxSpeed: 8,
                shipThrustAccel: 0.35,
                respawnDelaySec: 3,
                matchMinutes: 5
            }
        }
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
