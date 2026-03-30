import { describe, expect, it, vi } from 'vitest';
import {
    fetchMacroHistory,
    getChartCurrentDate,
    getChartMacroHistory,
    shouldStoreFetchedMacroHistory
} from '../useMacroHistory';

describe('useMacroHistory helpers', () => {
    it('prefers fetched history and date over broadcast values', () => {
        const fetched = {
            macroHistory: [{ week: 1 }],
            currentDate: '2026-01-01T00:00:00.000Z'
        };
        const broadcastHistory = [{ week: 2 }];

        expect(getChartMacroHistory(fetched as never, broadcastHistory as never)).toEqual([{ week: 1 }]);
        expect(getChartCurrentDate(fetched as never, '2026-02-02')).toBe('2026-01-01T00:00:00.000Z');
    });

    it('falls back to broadcast values and then Date.now', () => {
        const broadcastDate = '2026-03-01T00:00:00.000Z';
        expect(getChartMacroHistory(null, [{ week: 9 }] as never)).toEqual([{ week: 9 }]);
        expect(getChartCurrentDate(null, broadcastDate)).toBe(broadcastDate);
        expect(getChartCurrentDate(null, null)).toBeInstanceOf(Date);
    });

    it('stores fetched macro history only when not shrinking', () => {
        const current = { macroHistory: [{}, {}], currentDate: '2026-03-01' };
        const nextLonger = { macroHistory: [{}, {}, {}], currentDate: '2026-03-02' };
        const nextShorter = { macroHistory: [{}], currentDate: '2026-03-03' };

        expect(shouldStoreFetchedMacroHistory(current as never, nextLonger as never)).toBe(true);
        expect(shouldStoreFetchedMacroHistory(current as never, nextShorter as never)).toBe(false);
    });

    it('allows replace when series length is unchanged (e.g. revised points)', () => {
        const current = { macroHistory: [{}, {}], currentDate: '2026-03-01' };
        const sameLength = { macroHistory: [{}, {}], currentDate: '2026-03-02' };
        expect(shouldStoreFetchedMacroHistory(current as never, sameLength as never)).toBe(true);
    });

    it('fetches and parses macro history responses', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue({
                ok: true,
                json: async () => ({
                    macroHistory: [{ week: 3 }],
                    currentDate: '2026-03-01T00:00:00.000Z'
                })
            })
        );

        await expect(fetchMacroHistory('game-1')).resolves.toEqual({
            macroHistory: [{ week: 3 }],
            currentDate: '2026-03-01T00:00:00.000Z'
        });
    });

    it('returns null for non-ok responses', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
        await expect(fetchMacroHistory('game-1')).resolves.toBeNull();
    });
});
