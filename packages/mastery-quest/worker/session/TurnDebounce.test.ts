import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEBOUNCE_MS } from '@mastery-quest/game-core/mastery';
import { TurnDebounce } from './TurnDebounce';
import type { QueuedMessage } from './types';

function msg(slotIndex: number, text: string, gameId = 'g1'): QueuedMessage {
    return { gameId, slotIndex, text, kind: 'answer', timestamp: Date.now() };
}

describe('TurnDebounce', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('batches messages for the same slot after the debounce window', async () => {
        const debounce = new TurnDebounce();
        const onBatch = vi.fn().mockResolvedValue(undefined);
        debounce.enqueue(msg(1, 'one'));
        debounce.enqueue(msg(1, 'two'));
        debounce.schedule('g1', 1, onBatch);

        expect(onBatch).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
        expect(onBatch).toHaveBeenCalledTimes(1);
        expect(onBatch.mock.calls[0][2].map((m: QueuedMessage) => m.text)).toEqual(['one', 'two']);
        expect(debounce.queuedCount('g1', 1)).toBe(0);
    });

    it('keeps independent queues per slot', async () => {
        const debounce = new TurnDebounce();
        const onBatch = vi.fn().mockResolvedValue(undefined);
        debounce.enqueue(msg(1, 'a'));
        debounce.enqueue(msg(2, 'b'));
        debounce.schedule('g1', 1, onBatch);
        debounce.schedule('g1', 2, onBatch);

        await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
        expect(onBatch).toHaveBeenCalledTimes(2);
        const batches = onBatch.mock.calls.map(call => ({
            slot: call[1],
            texts: call[2].map((m: QueuedMessage) => m.text)
        }));
        expect(batches).toEqual(
            expect.arrayContaining([
                { slot: 1, texts: ['a'] },
                { slot: 2, texts: ['b'] }
            ])
        );
    });

    it('skips flush while an LLM turn is in flight and reschedules leftover messages', async () => {
        const debounce = new TurnDebounce();
        let release!: () => void;
        const gate = new Promise<void>(resolve => {
            release = resolve;
        });
        const onBatch = vi.fn().mockImplementation(async () => {
            await gate;
        });

        debounce.enqueue(msg(1, 'first'));
        debounce.schedule('g1', 1, onBatch);
        await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
        expect(onBatch).toHaveBeenCalledTimes(1);
        expect(debounce.isLlmInFlight('g1', 1)).toBe(true);

        debounce.enqueue(msg(1, 'second'));
        await debounce.flush('g1', 1, onBatch);
        expect(onBatch).toHaveBeenCalledTimes(1);

        release();
        await Promise.resolve();
        await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
        expect(onBatch).toHaveBeenCalledTimes(2);
        expect(onBatch.mock.calls[1][2].map((m: QueuedMessage) => m.text)).toEqual(['second']);
    });
});
