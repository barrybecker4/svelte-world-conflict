import { describe, expect, it, vi } from 'vitest';
import { logger } from '../platform/logger';
import { joinPendingGameWithRetry } from './joinRetry';

describe('joinPendingGameWithRetry', () => {
    it('succeeds on first attempt without logging info', async () => {
        const infoSpy = vi.spyOn(logger, 'info');
        const result = await joinPendingGameWithRetry({
            gameId: 'g1',
            attempt: async () => ({ outcome: 'success', result: { slot: 1 } })
        });
        expect(result).toEqual({ ok: true, result: { slot: 1 }, attemptsUsed: 1 });
        expect(infoSpy).not.toHaveBeenCalled();
        infoSpy.mockRestore();
    });

    it('retries and logs when second attempt succeeds', async () => {
        const warnSpy = vi.spyOn(logger, 'warn');
        const infoSpy = vi.spyOn(logger, 'info');
        let calls = 0;

        const result = await joinPendingGameWithRetry({
            gameId: 'g1',
            attempt: async () => {
                calls++;
                if (calls === 1) return { outcome: 'retry', reason: 'slot_taken' };
                return { outcome: 'success', result: { slot: 2 } };
            }
        });

        expect(result).toEqual({ ok: true, result: { slot: 2 }, attemptsUsed: 2 });
        expect(warnSpy).toHaveBeenCalledWith('Join retry needed', {
            gameId: 'g1',
            attempt: 1,
            reason: 'slot_taken'
        });
        expect(infoSpy).toHaveBeenCalledWith('Join succeeded after 2 attempts', {
            gameId: 'g1',
            attemptsUsed: 2
        });
        warnSpy.mockRestore();
        infoSpy.mockRestore();
    });

    it('returns 409 after max attempts', async () => {
        const errorSpy = vi.spyOn(logger, 'error');
        const result = await joinPendingGameWithRetry({
            gameId: 'g1',
            maxAttempts: 2,
            attempt: async () => ({ outcome: 'retry', reason: 'stale_read' })
        });
        expect(result).toEqual({ ok: false, error: 'Could not join, try again', statusCode: 409 });
        expect(errorSpy).toHaveBeenCalled();
        errorSpy.mockRestore();
    });
});
