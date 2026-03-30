import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useMacroHistoryPageSync, hydrateGameStateFromApi } from '../macroHistoryPageSync';
import * as macroFetch from '../useMacroHistory';
import type { MacroHistoryFetchResult } from '../useMacroHistory';

describe('useMacroHistoryPageSync', () => {
    beforeEach(() => {
        vi.spyOn(macroFetch, 'fetchMacroHistory').mockResolvedValue({
            macroHistory: [{ date: new Date(), indicators: {} as never }],
            currentDate: new Date().toISOString()
        });
    });
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('refetchMacroHistory no-ops when gameId is null', async () => {
        let stored: MacroHistoryFetchResult | null = null;
        let intervalId: ReturnType<typeof setInterval> | null = null;
        const sync = useMacroHistoryPageSync({
            getGameId: () => null,
            getTimePeriod: () => 'month',
            getMacroHistoryForCharts: () => stored,
            setMacroHistoryForCharts: (v) => {
                stored = v;
            },
            getRefreshIntervalId: () => intervalId,
            setRefreshIntervalId: (id) => {
                intervalId = id;
            }
        });
        await sync.refetchMacroHistory();
        expect(macroFetch.fetchMacroHistory).not.toHaveBeenCalled();
    });

    it('refetchMacroHistory stores result when gameId is set', async () => {
        let stored: MacroHistoryFetchResult | null = null;
        let intervalId: ReturnType<typeof setInterval> | null = null;
        const sync = useMacroHistoryPageSync({
            getGameId: () => 'g1',
            getTimePeriod: () => 'month',
            getMacroHistoryForCharts: () => stored,
            setMacroHistoryForCharts: (v) => {
                stored = v;
            },
            getRefreshIntervalId: () => intervalId,
            setRefreshIntervalId: (id) => {
                intervalId = id;
            }
        });
        await sync.refetchMacroHistory();
        expect(macroFetch.fetchMacroHistory).toHaveBeenCalledWith('g1');
        expect(stored).not.toBeNull();
        expect(stored!.macroHistory).toHaveLength(1);
    });

    it('clearRefreshInterval clears id', () => {
        const fake = setInterval(() => {}, 9999);
        let intervalId: ReturnType<typeof setInterval> | null = fake;
        let stored: MacroHistoryFetchResult | null = null;
        const sync = useMacroHistoryPageSync({
            getGameId: () => 'g1',
            getTimePeriod: () => 'month',
            getMacroHistoryForCharts: () => stored,
            setMacroHistoryForCharts: (v) => {
                stored = v;
            },
            getRefreshIntervalId: () => intervalId,
            setRefreshIntervalId: (id) => {
                intervalId = id;
            }
        });
        sync.clearRefreshInterval();
        expect(intervalId).toBeNull();
    });

    it('setupRefreshInterval replaces previous interval', () => {
        vi.useFakeTimers();
        let intervalId: ReturnType<typeof setInterval> | null = null;
        let stored: MacroHistoryFetchResult | null = null;
        const sync = useMacroHistoryPageSync({
            getGameId: () => 'g1',
            getTimePeriod: () => 'month',
            getMacroHistoryForCharts: () => stored,
            setMacroHistoryForCharts: (v) => {
                stored = v;
            },
            getRefreshIntervalId: () => intervalId,
            setRefreshIntervalId: (id) => {
                intervalId = id;
            }
        });
        sync.setupRefreshInterval();
        const first = intervalId;
        sync.setupRefreshInterval();
        expect(intervalId).not.toBe(first);
        sync.clearRefreshInterval();
        vi.useRealTimers();
    });
});

describe('hydrateGameStateFromApi', () => {
    it('calls updateGameState when response has gameState', async () => {
        const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
            ok: true,
            json: async () => ({ gameState: { tick: 1 }, gameId: 'gid' })
        } as Response);
        const updateGameState = vi.fn();
        hydrateGameStateFromApi('gid', updateGameState);
        await vi.waitFor(() => expect(updateGameState).toHaveBeenCalled());
        expect(updateGameState).toHaveBeenCalledWith({ tick: 1 }, undefined, 'gid');
        fetchMock.mockRestore();
    });
});
