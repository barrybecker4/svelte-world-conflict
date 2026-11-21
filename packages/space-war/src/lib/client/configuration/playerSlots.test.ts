import { describe, expect, it } from 'vitest';
import { addAISlot, addOpenSlot, createDefaultSlots, getNextSlotIndex, removeSlot } from './playerSlots';
import { SPACE_WAR_CONSTANTS } from '#lib/game/constants/gameConstants.js';

describe('playerSlots', () => {
    it('finds next unused slot index', () => {
        const slots = createDefaultSlots('Pilot');
        expect(getNextSlotIndex(slots)).toBe(2);
    });

    it('creates default human + open slot for lobby join', () => {
        const slots = createDefaultSlots('Pilot');
        expect(slots).toHaveLength(2);
        expect(slots[0]).toMatchObject({ slotIndex: 0, type: 'Set', name: 'Pilot' });
        expect(slots[1]?.type).toBe('Open');
    });

    it('removing the open slot leaves a solo game', () => {
        const solo = removeSlot(createDefaultSlots('Pilot'), 1);
        expect(solo).toHaveLength(1);
        expect(removeSlot(solo!, 0)).toBeNull();
    });

    it('adds AI as a new slot', () => {
        const slots = createDefaultSlots('Pilot');
        const withAi = addAISlot(slots);
        expect(withAi).toHaveLength(3);
        expect(withAi?.[2]?.type).toBe('AI');
    });

    it('adds open and AI slots up to max players', () => {
        let slots = createDefaultSlots('Pilot');
        for (let i = 0; i < SPACE_WAR_CONSTANTS.MAX_PLAYERS - 2; i++) {
            const next = addOpenSlot(slots);
            expect(next).not.toBeNull();
            slots = next!;
        }
        expect(addOpenSlot(slots)).toBeNull();
        expect(addAISlot(slots)).toBeNull();
    });

    it('protects slot 0 on remove', () => {
        expect(removeSlot(createDefaultSlots('Pilot'), 0)).toBeNull();
    });

    it('removes non-host slots when above minimum', () => {
        const slots = createDefaultSlots('Pilot');
        const withOpen = addOpenSlot(slots)!;
        const removed = removeSlot(withOpen, 2);
        expect(removed).toHaveLength(2);
    });
});
