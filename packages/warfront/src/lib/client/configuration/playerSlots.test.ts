import { describe, expect, it } from 'vitest';
import { addAISlot, addOpenSlot, createDefaultSlots, getNextSlotIndex, removeSlot } from './playerSlots';
import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';

describe('playerSlots', () => {
    it('finds next unused slot index', () => {
        const slots = createDefaultSlots('Pilot');
        expect(getNextSlotIndex(slots)).toBe(2);
    });

    it('creates default human + AI so matches are winnable out of the box', () => {
        const slots = createDefaultSlots('Pilot');
        expect(slots).toHaveLength(2);
        expect(slots[0]).toMatchObject({ slotIndex: 0, type: 'Set', name: 'Pilot', spawnIndex: 0 });
        expect(slots[1]).toMatchObject({ slotIndex: 1, type: 'AI', spawnIndex: 1 });
    });

    it('adds AI as a new slot', () => {
        const slots = createDefaultSlots('Pilot');
        const withAi = addAISlot(slots);
        expect(withAi).toHaveLength(3);
        expect(withAi?.[2]?.type).toBe('AI');
    });

    it('adds open and AI slots up to max players', () => {
        let slots = createDefaultSlots('Pilot');
        while (slots.length < WARFRONT_CONSTANTS.MAX_PLAYERS) {
            const next = addOpenSlot(slots);
            expect(next).not.toBeNull();
            slots = next!;
        }
        expect(addOpenSlot(slots)).toBeNull();
        expect(addAISlot(slots)).toBeNull();
    });

    it('caps added slots at the selected arena capacity', () => {
        let slots = createDefaultSlots('Pilot');
        slots = addOpenSlot(slots, 3)!;
        expect(slots).toHaveLength(3);
        expect(addOpenSlot(slots, 3)).toBeNull();
        expect(addAISlot(slots, 3)).toBeNull();
    });

    it('protects slot 0 and minimum player count on remove', () => {
        const slots = createDefaultSlots('Pilot');
        expect(removeSlot(slots, 0)).toBeNull();
        const solo = removeSlot(slots, 1);
        expect(solo).toHaveLength(1);
        expect(removeSlot(solo!, 0)).toBeNull();
    });

    it('removes non-host slots when above minimum', () => {
        const slots = createDefaultSlots('Pilot');
        const withOpen = addOpenSlot(slots)!;
        const removed = removeSlot(withOpen, 2);
        expect(removed).toHaveLength(2);
    });
});
