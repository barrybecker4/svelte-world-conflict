import { describe, expect, it } from 'vitest';
import {
    addAISlot,
    addOpenSlot,
    createDefaultSlots,
    getNextSlotIndex,
    removeSlot,
    setSlot0Name,
    setSlotDifficulty
} from './playerSlots';
import { SNAKE_CONSTANTS } from '#lib/game/constants/gameConstants.js';

describe('playerSlots', () => {
    it('creates a single Set seat for the host', () => {
        expect(createDefaultSlots('Ada')).toEqual([{ slotIndex: 0, type: 'Set', name: 'Ada' }]);
    });

    it('appends open and AI seats with the next free index', () => {
        const base = createDefaultSlots('Ada');
        const withOpen = addOpenSlot(base)!;
        expect(withOpen).toHaveLength(2);
        expect(withOpen[1]).toEqual({ slotIndex: 1, type: 'Open' });

        const withAi = addAISlot(withOpen)!;
        expect(withAi[2]).toMatchObject({ slotIndex: 2, type: 'AI', difficulty: 'easy' });
        expect(getNextSlotIndex(withAi)).toBe(3);
    });

    it('adds AI seats with the same difficulty as the last AI', () => {
        let slots = addAISlot(createDefaultSlots('Ada'))!;
        expect(slots[1]).toMatchObject({ type: 'AI', difficulty: 'easy' });

        slots = setSlotDifficulty(slots, 1, 'hard');
        slots = addAISlot(slots)!;
        expect(slots[2]).toMatchObject({ type: 'AI', difficulty: 'hard' });

        slots = setSlotDifficulty(slots, 2, 'medium');
        slots = addAISlot(slots)!;
        expect(slots[3]).toMatchObject({ type: 'AI', difficulty: 'medium' });
    });

    it('returns null when the roster is full or host seat cannot be removed', () => {
        let slots = createDefaultSlots('Ada');
        while (slots.length < SNAKE_CONSTANTS.MAX_PLAYERS) {
            slots = addOpenSlot(slots)!;
        }
        expect(addOpenSlot(slots)).toBeNull();
        expect(addAISlot(slots)).toBeNull();
        expect(removeSlot(slots, 0)).toBeNull();
        expect(removeSlot(createDefaultSlots('Ada'), 1)).toBeNull();
    });

    it('removes non-host seats and updates difficulty / host name', () => {
        const slots = addAISlot(addOpenSlot(createDefaultSlots('Ada'))!)!;
        expect(removeSlot(slots, 1)).toEqual([
            { slotIndex: 0, type: 'Set', name: 'Ada' },
            expect.objectContaining({ slotIndex: 2, type: 'AI' })
        ]);
        expect(setSlotDifficulty(slots, 2, 'hard')[2]).toMatchObject({
            slotIndex: 2,
            difficulty: 'hard'
        });
        expect(setSlot0Name(slots, 'Bob')[0]).toEqual({
            slotIndex: 0,
            type: 'Set',
            name: 'Bob'
        });
    });

    it('throws when asking for a free index with a full roster', () => {
        let slots = createDefaultSlots('Ada');
        while (slots.length < SNAKE_CONSTANTS.MAX_PLAYERS) {
            slots = addOpenSlot(slots)!;
        }
        expect(() => getNextSlotIndex(slots)).toThrow(/No free player slot/);
    });
});
