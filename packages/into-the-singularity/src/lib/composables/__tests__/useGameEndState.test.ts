import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatGameEndDate } from '../useGameEndState';
import { computeShowLeaveActions, computeWeWon, computeWeWonLastStanding } from '../game-end/gameEndSelectors';
import { startGameEndPoll } from '../game-end/gameEndFetch';

async function flushPromises(): Promise<void> {
    await Promise.resolve();
    await Promise.resolve();
}

describe('game-end helpers', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.stubGlobal('window', {});
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    it('formats valid dates and rejects invalid ones', () => {
        expect(formatGameEndDate('2026-03-01T12:00:00.000Z')).toBe('Mar 1, 2026');
        expect(formatGameEndDate('not-a-date')).toBeNull();
    });

    it('computes win and leave-action state', () => {
        expect(
            computeWeWonLastStanding(
                {
                    companies: new Map([
                        ['c1', { status: 'active', founderId: 'player-1' }],
                        ['c2', { status: 'bankrupt', founderId: 'player-2' }]
                    ])
                } as never,
                'player-1'
            )
        ).toBe(true);

        expect(
            computeWeWonLastStanding(
                {
                    companies: new Map([
                        ['c1', { status: 'active', founderId: 'player-1' }],
                        ['c2', { status: 'acquired', founderId: 'player-2' }]
                    ])
                } as never,
                'player-1'
            )
        ).toBe(true);

        expect(computeWeWon(false, 'COMPLETED', 'company-1', 'company-1')).toBe(true);
        expect(computeShowLeaveActions(false, 'active', false, false)).toBe(false);
        expect(computeShowLeaveActions(false, 'bankrupt', false, false)).toBe(true);
    });

    it('polls until completion and stops after cleanup', async () => {
        const onData = vi.fn();
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({ status: 'ACTIVE' })
            })
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({ status: 'COMPLETED', winnerCompanyId: 'winner-1' })
            });

        vi.stubGlobal('fetch', fetchMock);

        const cleanup = startGameEndPoll('game-1', onData);
        await flushPromises();
        expect(onData).toHaveBeenCalledTimes(1);

        await vi.advanceTimersByTimeAsync(5000);
        await flushPromises();

        expect(onData).toHaveBeenCalledTimes(2);
        expect(onData).toHaveBeenLastCalledWith({
            status: 'COMPLETED',
            winnerCompanyId: 'winner-1'
        });

        cleanup();
        await vi.advanceTimersByTimeAsync(5000);
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('does not schedule further polls when shouldAbortPoll becomes true', async () => {
        const onData = vi.fn();
        let abort = false;
        const fetchMock = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({ status: 'ACTIVE' })
        });

        vi.stubGlobal('fetch', fetchMock);

        const cleanup = startGameEndPoll('game-1', onData, { shouldAbortPoll: () => abort });
        await flushPromises();
        expect(fetchMock).toHaveBeenCalledTimes(1);

        abort = true;
        await vi.advanceTimersByTimeAsync(5000);
        await flushPromises();
        expect(fetchMock).toHaveBeenCalledTimes(1);

        cleanup();
    });
});
