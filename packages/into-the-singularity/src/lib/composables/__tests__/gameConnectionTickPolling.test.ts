import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    buildTickCallback,
    extractRecordFromMessage,
    extractRecordFromUnknown,
    fetchTickPayload,
    processTickResult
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
        expect(extractRecordFromMessage({})).toBeUndefined();
        expect(extractRecordFromUnknown(null)).toBeUndefined();
        expect(
            extractRecordFromMessage({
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

    describe('processTickResult', () => {
        it('stops polling and updates when COMPLETED with gameState', () => {
            const onGameUpdate = vi.fn();
            const stopPolling = vi.fn();
            const onGameEnd = vi.fn();
            processTickResult(
                {
                    status: 'COMPLETED',
                    winnerCompanyId: 'w1',
                    gameState: { tickCount: 9 } as never
                },
                { onGameUpdate, stopPolling, onGameEnd }
            );
            expect(stopPolling).toHaveBeenCalledTimes(1);
            expect(onGameEnd).not.toHaveBeenCalled();
            expect(onGameUpdate).toHaveBeenCalledWith(
                { tickCount: 9 },
                {
                    status: 'COMPLETED',
                    winnerCompanyId: 'w1',
                    winnerCompanyName: undefined,
                    endReason: undefined
                },
                undefined
            );
        });

        it('stops polling and invokes onGameEnd when COMPLETED without gameState', () => {
            const onGameUpdate = vi.fn();
            const stopPolling = vi.fn();
            const onGameEnd = vi.fn();
            processTickResult(
                { status: 'COMPLETED', winnerCompanyId: 'w2' },
                { onGameUpdate, stopPolling, onGameEnd }
            );
            expect(stopPolling).toHaveBeenCalledTimes(1);
            expect(onGameEnd).toHaveBeenCalledWith({
                status: 'COMPLETED',
                winnerCompanyId: 'w2',
                winnerCompanyName: undefined,
                endReason: undefined
            });
            expect(onGameUpdate).not.toHaveBeenCalled();
        });

        it('does not stop or update when no gameState and not completed', () => {
            const onGameUpdate = vi.fn();
            const stopPolling = vi.fn();
            processTickResult({ status: 'ACTIVE' }, { onGameUpdate, stopPolling });
            expect(stopPolling).not.toHaveBeenCalled();
            expect(onGameUpdate).not.toHaveBeenCalled();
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

    it('invokes onGameEnd when tick completes without gameState', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue({
                ok: true,
                json: async () => ({
                    status: 'COMPLETED',
                    winnerCompanyId: 'winner-orphan'
                })
            })
        );

        const onGameUpdate = vi.fn();
        const stopPolling = vi.fn();
        const onGameEnd = vi.fn();
        const callback = buildTickCallback('game-1', onGameUpdate, stopPolling, onGameEnd);

        await callback();

        expect(stopPolling).toHaveBeenCalledTimes(1);
        expect(onGameEnd).toHaveBeenCalledWith({
            status: 'COMPLETED',
            winnerCompanyId: 'winner-orphan',
            winnerCompanyName: undefined,
            endReason: undefined
        });
        expect(onGameUpdate).not.toHaveBeenCalled();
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
