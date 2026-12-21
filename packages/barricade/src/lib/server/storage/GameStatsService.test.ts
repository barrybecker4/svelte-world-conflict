import { describe, expect, it } from 'vitest';
import { GameStatsService } from './GameStatsService';

function setupPlatform(): { platform: App.Platform; records: Map<string, string> } {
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
    return { platform: { env: { BARRICADE_KV: kv } } as unknown as App.Platform, records };
}

describe('Barricade GameStatsService', () => {
    it('writes usage-stats field names alongside historical barricade fields', async () => {
        const { platform, records } = setupPlatform();
        const stats = GameStatsService.create(platform);
        await stats.recordGameStarted();
        await stats.recordGameCompleted();

        const today = new Date().toISOString().split('T')[0];
        const daily = JSON.parse(records.get(`bar_stats:${today}`) ?? '{}') as Record<string, number>;
        expect(daily.gamesStarted).toBe(1);
        expect(daily.completedGames).toBe(1);
        expect(daily.started).toBe(1);
        expect(daily.completed).toBe(1);
    });
});
