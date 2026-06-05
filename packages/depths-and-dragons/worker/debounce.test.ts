import { describe, it, expect, vi } from 'vitest';
import { DEBOUNCE_MS } from '@dnd/game-core/turn/sessionConstants';

describe('debounce constant', () => {
    it('is 2 seconds', () => {
        expect(DEBOUNCE_MS).toBe(2000);
    });
});

describe('debounce queue pattern', () => {
    it('coalesces rapid enqueue before flush', async () => {
        const queue: string[] = [];
        let timer: ReturnType<typeof setTimeout> | null = null;
        const flush = vi.fn();

        function enqueue(msg: string) {
            queue.push(msg);
            if (timer) clearTimeout(timer);
            timer = setTimeout(() => {
                timer = null;
                flush([...queue]);
                queue.length = 0;
            }, 50);
        }

        enqueue('a');
        enqueue('b');
        enqueue('c');
        await new Promise((r) => setTimeout(r, 80));
        expect(flush).toHaveBeenCalledTimes(1);
        expect(flush.mock.calls[0][0]).toEqual(['a', 'b', 'c']);
    });
});
