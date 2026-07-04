import { describe, expect, it, vi } from 'vitest';
import {
    findFirstEmptyNamedSeat,
    findFirstOpenConfiguredSlot,
    findFirstUnclaimedStudentSlot,
    joinPendingGameWithRetry,
    assertPendingVersionUnchanged,
    isCurrentPlayerForSlot,
    PendingVersionConflictError
} from './lobbyJoin';
import { logger } from './logger';

describe('findFirstEmptyNamedSeat', () => {
    it('returns first seat without a name', () => {
        expect(
            findFirstEmptyNamedSeat([
                { slotIndex: 0, name: 'Host' },
                { slotIndex: 1, name: '' },
                { slotIndex: 2, name: 'Bob' }
            ])
        ).toBe(1);
    });

    it('returns -1 when full', () => {
        expect(
            findFirstEmptyNamedSeat([
                { slotIndex: 0, name: 'Host' },
                { slotIndex: 1, name: 'Bob' }
            ])
        ).toBe(-1);
    });
});

describe('findFirstOpenConfiguredSlot', () => {
    it('returns lowest open slot not yet taken', () => {
        expect(
            findFirstOpenConfiguredSlot(
                {
                    playerSlots: [
                        { slotIndex: 0, type: 'Set' },
                        { slotIndex: 1, type: 'Open' },
                        { slotIndex: 2, type: 'Open' }
                    ]
                },
                [{ slotIndex: 0, name: 'Host' }]
            )
        ).toBe(1);
    });

    it('skips taken open slots', () => {
        expect(
            findFirstOpenConfiguredSlot(
                {
                    playerSlots: [
                        { slotIndex: 0, type: 'Set' },
                        { slotIndex: 1, type: 'Open' },
                        { slotIndex: 2, type: 'Open' }
                    ]
                },
                [
                    { slotIndex: 0 },
                    { slotIndex: 1 }
                ]
            )
        ).toBe(2);
    });
});

describe('findFirstUnclaimedStudentSlot', () => {
    it('returns first unclaimed student slot', () => {
        expect(
            findFirstUnclaimedStudentSlot({
                players: [{ slotIndex: 0 }, { slotIndex: 1 }],
                playerRoles: { '0': 'student', '1': 'student' },
                slotClaims: { '0': 'claim-0' }
            })
        ).toBe(1);
    });
});

describe('isCurrentPlayerForSlot', () => {
    it('matches by player name when slot index differs', () => {
        expect(
            isCurrentPlayerForSlot({
                slotIndex: 1,
                slotPlayerName: 'Alice',
                currentPlayerName: 'Alice',
                currentPlayerId: 2
            })
        ).toBe(true);
    });

    it('falls back to slot index when names are missing', () => {
        expect(
            isCurrentPlayerForSlot({
                slotIndex: 1,
                slotPlayerName: 'Bob',
                currentPlayerId: 1
            })
        ).toBe(true);
    });
});

describe('assertPendingVersionUnchanged', () => {
    it('throws when lastUpdateAt changed', () => {
        expect(() => assertPendingVersionUnchanged(100, { lastUpdateAt: 200 })).toThrow(
            PendingVersionConflictError
        );
    });
});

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
