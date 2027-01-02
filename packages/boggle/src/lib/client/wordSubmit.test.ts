import { describe, expect, it } from 'vitest';
import {
    createSerialAsyncQueue,
    formatWordSubmitError,
    restoreDraftAfterFailedSubmit
} from './wordSubmit';

describe('formatWordSubmitError', () => {
    it('names the failed word in the error', () => {
        expect(formatWordSubmitError('shy', 'Game was modified by another request. Please retry.')).toBe(
            'Could not save "SHY": Game was modified by another request. Please retry.'
        );
    });
});

describe('restoreDraftAfterFailedSubmit', () => {
    it('restores the failed word when the draft is empty', () => {
        expect(restoreDraftAfterFailedSubmit('', 'SHY')).toBe('SHY');
    });

    it('keeps newer typing when the draft is not empty', () => {
        expect(restoreDraftAfterFailedSubmit('nth', 'SHY')).toBe('nth');
    });
});

describe('createSerialAsyncQueue', () => {
    it('runs enqueued tasks one after another', async () => {
        const enqueue = createSerialAsyncQueue();
        const order: string[] = [];

        const first = enqueue(async () => {
            order.push('start-a');
            await new Promise(resolve => setTimeout(resolve, 30));
            order.push('end-a');
            return 'a';
        });
        const second = enqueue(async () => {
            order.push('start-b');
            order.push('end-b');
            return 'b';
        });

        await expect(Promise.all([first, second])).resolves.toEqual(['a', 'b']);
        expect(order).toEqual(['start-a', 'end-a', 'start-b', 'end-b']);
    });

    it('continues the queue after a rejected task', async () => {
        const enqueue = createSerialAsyncQueue();
        const first = enqueue(async () => {
            throw new Error('boom');
        });
        const second = enqueue(async () => 'ok');

        await expect(first).rejects.toThrow('boom');
        await expect(second).resolves.toBe('ok');
    });
});
