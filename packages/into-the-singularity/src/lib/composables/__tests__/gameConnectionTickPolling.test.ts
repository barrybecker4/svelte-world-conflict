import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    buildTickCallback,
    extractRecordFromMessage,
    extractRecordFromTickResult,
    extractRecordFromUnknown,
    fetchTickPayload
} from '../gameConnectionTickPolling';

describe('gameConnectionTickPolling', () => {
    beforeEach(() => {
        vi.stubGlobal('document', {
            hidden: false,
            hasFocus: () => true
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    it('extracts game-end records only when fields exist', () => {
        expect(extractRecordFromTickResult({})).toBeUndefined();
        expect(extractRecordFromMessage({})).toBeUndefined();
        expect(extractRecordFromUnknown(null)).toBeUndefined();
        expect(
            extractRecordFromTickResult({
                status: 'COMPLETED',
                winnerCompanyId: 'company-1'
            })
        ).toEqual({
            status: 'COMPLETED',
            winnerCompanyId: 'company-1',
            winnerCompanyName: undefined,
            endReason: undefined
        });
    });

    it('returns null when tick fetch fails or is not ok', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
        await expect(fetchTickPayload('game-1')).resolves.toBeNull();

        vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network')));
        await expect(fetchTickPayload('game-1')).resolves.toBeNull();
    });

    it('skips polling work while document is hidden', async () => {
        vi.stubGlobal('document', {
            hidden: true,
            hasFocus: () => true
        });
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);

        const onGameUpdate = vi.fn();
        const stopPolling = vi.fn();
        const callback = buildTickCallback('game-1', onGameUpdate, stopPolling);

        await callback();

        expect(fetchMock).not.toHaveBeenCalled();
        expect(onGameUpdate).not.toHaveBeenCalled();
        expect(stopPolling).not.toHaveBeenCalled();
    });

    it('stops polling when tick response completes the game', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue({
                ok: true,
                json: async () => ({
                    status: 'COMPLETED',
                    winnerCompanyId: 'winner-1',
                    gameState: { tickCount: 12 }
                })
            })
        );

        const onGameUpdate = vi.fn();
        const stopPolling = vi.fn();
        const callback = buildTickCallback('game-1', onGameUpdate, stopPolling);

        await callback();

        expect(stopPolling).toHaveBeenCalledTimes(1);
        expect(onGameUpdate).toHaveBeenCalledWith(
            { tickCount: 12 },
            {
                status: 'COMPLETED',
                winnerCompanyId: 'winner-1',
                winnerCompanyName: undefined,
                endReason: undefined
            },
            undefined
        );
    });

    it('passes lastUpdateAt as sync meta when present on tick response', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue({
                ok: true,
                json: async () => ({
                    gameState: { tickCount: 3 },
                    lastUpdateAt: 555
                })
            })
        );

        const onGameUpdate = vi.fn();
        const stopPolling = vi.fn();
        const callback = buildTickCallback('game-1', onGameUpdate, stopPolling);

        await callback();

        expect(onGameUpdate).toHaveBeenCalledWith({ tickCount: 3 }, undefined, { lastUpdateAt: 555 });
    });
});
