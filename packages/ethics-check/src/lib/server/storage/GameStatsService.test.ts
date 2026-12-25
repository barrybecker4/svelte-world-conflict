import { describe, expect, it } from 'vitest';
import { createPendingEthicsState } from '#lib/game/startFromLobby.js';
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
    return { env: { ETHICS_CHECK_KV: kv } } as unknown as App.Platform;
}

function makeGame(): GameRecord {
    return {
        gameId: 'echeck-stats',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 3,
        players: [
            { slotIndex: 0, name: 'Alice', color: '#fff', isAI: false },
            { slotIndex: 1, name: 'Bob', color: '#000', isAI: false },
            { slotIndex: 2, name: 'Carol', color: '#0f0', isAI: false }
        ],
        ethicsState: createPendingEthicsState(),
        createdAt: Date.now(),
        lastMoveAt: Date.now(),
        lastUpdateAt: Date.now()
    };
}

describe('Ethics Check GameStatsService', () => {
    it('records started and completed games under echeck_stats:YYYY-MM-DD', async () => {
        const stats = GameStatsService.create(setupPlatform());
        const game = makeGame();
        await stats.recordGameStarted(game);
        await stats.recordGameCompleted({ ...game, status: 'COMPLETED' });

        const today = new Date().toISOString().split('T')[0];
        const daily = await stats.getDailyStats(today);
        expect(daily?.gamesStarted).toBe(1);
        expect(daily?.completedGames).toBe(1);
        expect(daily?.totalHumanPlayers).toBe(3);
        expect(daily?.gamesWithMultipleHumans).toBe(1);
        expect(daily?.startedPlayerNames).toEqual(['Alice', 'Bob', 'Carol']);
        expect(daily?.uniquePlayerNames).toEqual(['Alice', 'Bob', 'Carol']);
    });

    it('records abandoned ACTIVE games as incomplete with Abandoned error', async () => {
        const stats = GameStatsService.create(setupPlatform());
        await stats.recordGameAbandoned('echeck-abandoned');

        const today = new Date().toISOString().split('T')[0];
        const daily = await stats.getDailyStats(today);
        expect(daily?.incompleteGames).toBe(1);
        expect(daily?.errors).toEqual([
            expect.objectContaining({ type: 'Abandoned', message: 'Abandoned echeck-abandoned' })
        ]);
    });
});
