import { describe, expect, it, vi } from 'vitest';
import { withOpeningLock } from './openingLocks';

describe('withOpeningLock', () => {
    it('runs the first caller and makes the second await without re-running', async () => {
        const locks = new Map<string, Promise<void>>();
        const fn = vi.fn(async () => {
            await new Promise(r => setTimeout(r, 30));
        });

        await Promise.all([withOpeningLock(locks, 'k', fn), withOpeningLock(locks, 'k', fn)]);

        expect(fn).toHaveBeenCalledTimes(1);
        expect(locks.size).toBe(0);
    });

    it('allows a new run after the first completes', async () => {
        const locks = new Map<string, Promise<void>>();
        const fn = vi.fn(async () => {});

        await withOpeningLock(locks, 'k', fn);
        await withOpeningLock(locks, 'k', fn);

        expect(fn).toHaveBeenCalledTimes(2);
    });
});
