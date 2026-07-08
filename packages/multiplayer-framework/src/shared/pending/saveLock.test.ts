import { describe, expect, it } from 'vitest';
import { withPendingGameSaveLock } from './saveLock';

function delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}

describe('withPendingGameSaveLock', () => {
    it('serializes concurrent saves for the same gameId', async () => {
        const order: number[] = [];

        const first = withPendingGameSaveLock('g1', async () => {
            order.push(1);
            await delay(20);
            order.push(2);
            return 'a';
        });

        const second = withPendingGameSaveLock('g1', async () => {
            order.push(3);
            return 'b';
        });

        await expect(Promise.all([first, second])).resolves.toEqual(['a', 'b']);
        expect(order).toEqual([1, 2, 3]);
    });

    it('does not block saves for different gameIds', async () => {
        const order: number[] = [];

        const slow = withPendingGameSaveLock('g1', async () => {
            await delay(30);
            order.push(1);
        });

        const fast = withPendingGameSaveLock('g2', async () => {
            order.push(2);
        });

        await Promise.all([slow, fast]);
        expect(order).toEqual([2, 1]);
    });

    it('allows a new save after a failed save', async () => {
        await expect(
            withPendingGameSaveLock('g1', async () => {
                throw new Error('save failed');
            })
        ).rejects.toThrow('save failed');

        await expect(withPendingGameSaveLock('g1', async () => 'ok')).resolves.toBe('ok');
    });

    it('starts a fresh chain after the previous one settles', async () => {
        await withPendingGameSaveLock('g1', async () => {
            await delay(10);
            return 'first';
        });

        const started = Date.now();
        await withPendingGameSaveLock('g1', async () => 'second');
        expect(Date.now() - started).toBeLessThan(50);
    });
});
