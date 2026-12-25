import { describe, expect, it } from 'vitest';
import { createPendingEthicsState } from '#lib/game/startFromLobby.js';
import type { GameRecord } from '#lib/game/types.js';
import { GameStatsService } from './GameStatsService';
import { recordGameStatsAfterSave } from './gameStatsAfterSave';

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

function makeGame(status: GameRecord['status'], playerCount = 3): GameRecord {
    const players = Array.from({ length: playerCount }, (_, slotIndex) => ({
        slotIndex,
        name: `P${slotIndex}`,
        color: '#fff',
        isAI: false
    }));
    return {
        gameId: 'echeck-after-save',
        status,
        hostSlotIndex: 0,
        maxPlayers: playerCount,
        players,
        ethicsState: createPendingEthicsState(),
        createdAt: Date.now(),
        lastMoveAt: Date.now(),
        lastUpdateAt: Date.now()
    };
}

describe('recordGameStatsAfterSave', () => {
    it('records a start only when entering ACTIVE from a non-ACTIVE status', async () => {
        const platform = setupPlatform();
        await recordGameStatsAfterSave(platform, makeGame('ACTIVE'), 'PENDING');
        await recordGameStatsAfterSave(platform, makeGame('ACTIVE'), 'ACTIVE');

        const today = new Date().toISOString().split('T')[0];
        const daily = await GameStatsService.create(platform).getDailyStats(today);
        expect(daily?.gamesStarted).toBe(1);
        expect(daily?.completedGames).toBe(0);
    });

    it('does not record a start for PENDING lobby creates', async () => {
        const platform = setupPlatform();
        await recordGameStatsAfterSave(platform, makeGame('PENDING'), undefined);

        const today = new Date().toISOString().split('T')[0];
        const daily = await GameStatsService.create(platform).getDailyStats(today);
        expect(daily).toBeNull();
    });

    it('records completion with human player count when entering COMPLETED', async () => {
        const platform = setupPlatform();
        await recordGameStatsAfterSave(platform, makeGame('COMPLETED', 8), 'ACTIVE');
        await recordGameStatsAfterSave(platform, makeGame('COMPLETED', 8), 'COMPLETED');

        const today = new Date().toISOString().split('T')[0];
        const daily = await GameStatsService.create(platform).getDailyStats(today);
        expect(daily?.completedGames).toBe(1);
        expect(daily?.totalHumanPlayers).toBe(8);
        expect(daily?.gamesWithMultipleHumans).toBe(1);
    });
});
