import { describe, expect, it } from 'vitest';
import { createInitialState } from '#lib/game/logic.js';
import type { GameRecord } from '#lib/game/types.js';
import { GameStatsService } from './GameStatsService';

function setupPlatform(): App.Platform {
    const records = new Map<string, string>();
    const kv = {
        get: async (key: string) => records.get(key) ?? null,
        put: async (key: string, value: string) => {
            records.set(key, value);
        },
        delete: async (key: string) => {
            records.delete(key);
        }
    };
    return { env: { Q_DAY_KV: kv } } as unknown as App.Platform;
}

function makeGame(overrides: Partial<GameRecord> = {}): GameRecord {
    const gameId = overrides.gameId ?? 'qd-stats-test';
    return {
        gameId,
        status: 'ACTIVE',
        hostSlotIndex: 0,
        players: [
            { slotIndex: 0, name: 'Alice', color: '#0d9488', isAI: false },
            { slotIndex: 1, name: 'Bob', color: '#2563eb', isAI: false }
        ],
        qDayState: createInitialState(gameId, 1, [
            { slotIndex: 0, name: 'Alice', isAI: false },
            { slotIndex: 1, name: 'Bob', isAI: false }
        ]),
        createdAt: Date.now(),
        lastMoveAt: Date.now(),
        lastUpdateAt: Date.now(),
        currentPlayerSlot: 0,
        ...overrides
    };
}

describe('Q-Day GameStatsService', () => {
    it('records started games under qd_stats:YYYY-MM-DD', async () => {
        const platform = setupPlatform();
        const stats = GameStatsService.create(platform);
        await stats.recordGameStarted(makeGame());

        const today = new Date().toISOString().split('T')[0];
        const daily = await stats.getDailyStats(today);
        expect(daily?.gamesStarted).toBe(1);
        expect(daily?.startedPlayerNames).toEqual(['Alice', 'Bob']);
    });

    it('records completed games and human/AI counts', async () => {
        const platform = setupPlatform();
        const stats = GameStatsService.create(platform);
        await stats.recordGameCompleted(
            makeGame({
                status: 'COMPLETED',
                players: [
                    { slotIndex: 0, name: 'Alice', color: '#0d9488', isAI: false },
                    { slotIndex: 1, name: 'AI-1', color: '#2563eb', isAI: true }
                ]
            })
        );

        const today = new Date().toISOString().split('T')[0];
        const daily = await stats.getDailyStats(today);
        expect(daily?.completedGames).toBe(1);
        expect(daily?.totalHumanPlayers).toBe(1);
        expect(daily?.totalAiPlayers).toBe(1);
        expect(daily?.uniquePlayerNames).toEqual(['Alice']);
    });

    it('records abandoned games as incomplete', async () => {
        const platform = setupPlatform();
        const stats = GameStatsService.create(platform);
        await stats.recordGameAbandoned('qd-abandoned');

        const today = new Date().toISOString().split('T')[0];
        const daily = await stats.getDailyStats(today);
        expect(daily?.incompleteGames).toBe(1);
    });
});
