import { describe, it, expect } from 'vitest';
import { parseClientAction } from './parseClientAction';

describe('parseClientAction', () => {
    it('accepts valid turn actions', () => {
        expect(parseClientAction({ type: 'turn', slotIndex: 0, direction: 1 })).toEqual({
            type: 'turn',
            slotIndex: 0,
            direction: 1
        });
        expect(parseClientAction({ type: 'turn', slotIndex: 2, direction: -1 })).toEqual({
            type: 'turn',
            slotIndex: 2,
            direction: -1
        });
    });

    it('ignores client-provided atTick', () => {
        const action = parseClientAction({ type: 'turn', slotIndex: 0, direction: 1, atTick: 99 });
        expect(action).toEqual({ type: 'turn', slotIndex: 0, direction: 1 });
    });

    it('rejects invalid payloads', () => {
        expect(parseClientAction(null)).toBeNull();
        expect(parseClientAction({ type: 'turn', slotIndex: 0, direction: 0 })).toBeNull();
        expect(parseClientAction({ type: 'turn', direction: 1 })).toBeNull();
        expect(parseClientAction({ type: 'resign', slotIndex: 0 })).toBeNull();
    });
});
