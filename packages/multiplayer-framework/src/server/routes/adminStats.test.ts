import { describe, expect, it } from 'vitest';
import { createAdminStatsHandler } from './adminStats';

describe('createAdminStatsHandler', () => {
    it('returns daily stats with fix version', async () => {
        const handler = createAdminStatsHandler({
            statsFixVersion: 'test-v1',
            appVersion: '1.0.0',
            createStatsService: () => ({
                getStatsForLastNDays: async () => [],
                getDailyStats: async () => ({ date: '2026-01-01', games: 3 })
            })
        });

        const response = await handler({
            url: new URL('http://localhost/api/admin/stats'),
            platform: {}
        });
        const body = await response.json();

        expect(response.status).toBe(200);
        expect(body.statsFixVersion).toBe('test-v1');
        expect(body.version).toBe('1.0.0');
        expect(body.games).toBe(3);
    });

    it('returns multi-day stats', async () => {
        const handler = createAdminStatsHandler({
            statsFixVersion: 'test-v1',
            createStatsService: () => ({
                getStatsForLastNDays: async days => [{ days }],
                getDailyStats: async () => null
            })
        });

        const response = await handler({
            url: new URL('http://localhost/api/admin/stats?days=7'),
            platform: {}
        });
        const body = await response.json();

        expect(body.stats).toEqual([{ days: 7 }]);
    });
});
