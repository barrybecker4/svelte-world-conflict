import { describe, expect, it, vi } from 'vitest';
import { VersionConflictError } from '../pending/version';
import { mutateGameRecordWithRetry } from './mutateGameRecord';

type Game = { lastUpdateAt: number; value: number };

describe('mutateGameRecordWithRetry', () => {
    it('saves after a successful apply', async () => {
        const game: Game = { lastUpdateAt: 100, value: 0 };
        const saveGame = vi.fn(async (g: Game) => {
            g.lastUpdateAt = 200;
        });

        const outcome = await mutateGameRecordWithRetry({
            storage: {
                loadGame: async () => game,
                saveGame
            },
            gameId: 'g1',
            apply: g => {
                g.value += 1;
                return { ok: true as const };
            }
        });

        expect(outcome).toEqual({ kind: 'success', game, data: undefined });
        expect(game.value).toBe(1);
        expect(saveGame).toHaveBeenCalledWith(game, 100);
    });

    it('retries on version conflict then succeeds', async () => {
        const v1: Game = { lastUpdateAt: 100, value: 0 };
        const v2: Game = { lastUpdateAt: 200, value: 5 };
        const loadGame = vi
            .fn()
            .mockResolvedValueOnce(v1)
            .mockResolvedValueOnce(v2);
        const saveGame = vi
            .fn()
            .mockRejectedValueOnce(new VersionConflictError(100, 200, 'conflict'))
            .mockResolvedValueOnce(undefined);

        const outcome = await mutateGameRecordWithRetry({
            storage: { loadGame, saveGame },
            gameId: 'g1',
            apply: g => {
                g.value += 1;
                return { ok: true as const, data: g.value };
            }
        });

        expect(outcome).toMatchObject({ kind: 'success', data: 6 });
        expect(loadGame).toHaveBeenCalledTimes(2);
        expect(saveGame).toHaveBeenLastCalledWith(v2, 200);
    });

    it('returns rejected without saving', async () => {
        const saveGame = vi.fn();
        const outcome = await mutateGameRecordWithRetry({
            storage: {
                loadGame: async () => ({ lastUpdateAt: 1, value: 0 }),
                saveGame
            },
            gameId: 'g1',
            apply: () => ({ ok: false as const, reason: 'nope', details: { invalidWords: ['X'] } })
        });

        expect(outcome).toEqual({
            kind: 'rejected',
            reason: 'nope',
            details: { invalidWords: ['X'] }
        });
        expect(saveGame).not.toHaveBeenCalled();
    });

    it('returns hard abort without saving', async () => {
        const saveGame = vi.fn();
        const outcome = await mutateGameRecordWithRetry({
            storage: {
                loadGame: async () => ({ lastUpdateAt: 1, value: 0 }),
                saveGame
            },
            gameId: 'g1',
            apply: () => ({ ok: false as const, status: 403, error: 'Invalid player slot' })
        });

        expect(outcome).toEqual({
            kind: 'error',
            status: 403,
            error: 'Invalid player slot'
        });
        expect(saveGame).not.toHaveBeenCalled();
    });

    it('returns 409 when retries are exhausted', async () => {
        const game: Game = { lastUpdateAt: 100, value: 0 };
        const saveGame = vi
            .fn()
            .mockRejectedValue(new VersionConflictError(100, 200, 'conflict'));

        const outcome = await mutateGameRecordWithRetry({
            storage: {
                loadGame: async () => ({ ...game }),
                saveGame
            },
            gameId: 'g1',
            maxAttempts: 3,
            apply: () => ({ ok: true as const })
        });

        expect(outcome).toMatchObject({
            kind: 'error',
            status: 409,
            error: 'conflict',
            expectedLastUpdateAt: 100,
            actualLastUpdateAt: 200
        });
        expect(saveGame).toHaveBeenCalledTimes(3);
    });

    it('waits conflictRetryDelayMs before retrying a version conflict', async () => {
        vi.useFakeTimers();
        const v1: Game = { lastUpdateAt: 100, value: 0 };
        const v2: Game = { lastUpdateAt: 200, value: 5 };
        const loadGame = vi
            .fn()
            .mockResolvedValueOnce(v1)
            .mockResolvedValueOnce(v2);
        const saveGame = vi
            .fn()
            .mockRejectedValueOnce(new VersionConflictError(100, 200, 'conflict'))
            .mockResolvedValueOnce(undefined);

        const outcomePromise = mutateGameRecordWithRetry({
            storage: { loadGame, saveGame },
            gameId: 'g1',
            conflictRetryDelayMs: 40,
            apply: g => {
                g.value += 1;
                return { ok: true as const, data: g.value };
            }
        });

        await Promise.resolve();
        expect(saveGame).toHaveBeenCalledTimes(1);
        expect(loadGame).toHaveBeenCalledTimes(1);

        await vi.advanceTimersByTimeAsync(39);
        expect(loadGame).toHaveBeenCalledTimes(1);

        await vi.advanceTimersByTimeAsync(1);
        await expect(outcomePromise).resolves.toMatchObject({ kind: 'success', data: 6 });
        expect(loadGame).toHaveBeenCalledTimes(2);
        vi.useRealTimers();
    });

    it('runs prepare before apply', async () => {
        const game: Game = { lastUpdateAt: 100, value: 0 };
        const order: string[] = [];

        await mutateGameRecordWithRetry({
            storage: {
                loadGame: async () => game,
                saveGame: async () => undefined
            },
            gameId: 'g1',
            prepare: g => {
                order.push('prepare');
                g.value = 10;
            },
            apply: g => {
                order.push('apply');
                g.value += 1;
                return { ok: true as const };
            }
        });

        expect(order).toEqual(['prepare', 'apply']);
        expect(game.value).toBe(11);
    });
});
