import { describe, expect, it, vi } from 'vitest';
import { createPaintIndicatorEmitter } from './paintIndicatorInput';

describe('createPaintIndicatorEmitter', () => {
    it('emits on down/move cell changes and clears on end', () => {
        const onPaintIndicator = vi.fn();
        const emitter = createPaintIndicatorEmitter(onPaintIndicator);

        emitter.set(10);
        emitter.set(10); // deduped
        emitter.set(11);
        emitter.set(null);

        expect(onPaintIndicator.mock.calls).toEqual([[10], [11], [null]]);
        expect(emitter.lastCell).toBeNull();
    });

    it('no-ops without a callback', () => {
        const emitter = createPaintIndicatorEmitter();
        expect(() => {
            emitter.set(1);
            emitter.set(null);
        }).not.toThrow();
        expect(emitter.lastCell).toBeNull();
    });
});
