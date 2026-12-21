import { describe, expect, it } from 'vitest';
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
    return { env: { CODE_CRACKER_KV: kv } } as unknown as App.Platform;
}

describe('Code Cracker GameStatsService', () => {
    it('writes daily usage-stats keys instead of lifetime counters', async () => {
        const stats = GameStatsService.create(setupPlatform());
        await stats.recordGameStarted();
        await stats.recordGameCompleted();

        const today = new Date().toISOString().split('T')[0];
        const daily = await stats.getDailyStats(today);
        expect(daily?.gamesStarted).toBe(1);
        expect(daily?.completedGames).toBe(1);
    });
});
