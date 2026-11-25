import { describe, expect, it } from 'vitest';
import { setColorAtSlot } from './pegDraft.js';

describe('setColorAtSlot', () => {
    it('sets one slot and pads missing values with null', () => {
        expect(setColorAtSlot([1], 3, 1, 4)).toEqual([1, 4, null]);
    });

    it('overwrites an existing slot', () => {
        expect(setColorAtSlot([0, 1, 2], 3, 0, 6)).toEqual([6, 1, 2]);
    });
});
