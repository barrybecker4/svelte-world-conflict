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
import { SPLASH_CONSTANTS } from '#lib/game/constants/gameConstants.js';

describe('playerSlots', () => {
    it('finds next unused slot index', () => {
        const slots = createDefaultSlots('Pilot');
        expect(getNextSlotIndex(slots)).toBe(2);
    });

    it('creates default human and easy AI slots', () => {
        const slots = createDefaultSlots('Pilot');
        expect(slots).toHaveLength(2);
        expect(slots[0]).toMatchObject({ slotIndex: 0, type: 'Set', name: 'Pilot' });
        expect(slots[1]).toMatchObject({ slotIndex: 1, type: 'AI', difficulty: 'easy' });
    });

    it('adds AI as a new slot', () => {
        const slots = createDefaultSlots('Pilot');
        const withAi = addAISlot(slots);
        expect(withAi).toHaveLength(3);
        expect(withAi?.[2]?.type).toBe('AI');
    });

    it('adds open and AI slots up to max players', () => {
        let slots = createDefaultSlots('Pilot');
        for (let i = slots.length; i < SPLASH_CONSTANTS.MAX_PLAYERS; i++) {
            const next = addOpenSlot(slots);
            expect(next).not.toBeNull();
            slots = next!;
        }
        expect(addOpenSlot(slots)).toBeNull();
        expect(addAISlot(slots)).toBeNull();
    });

    it('protects slot 0 and minimum player count on remove', () => {
        const slots = createDefaultSlots('Pilot');
        expect(removeSlot(slots, 0)).toBeNull();
        expect(removeSlot(slots, 1)).toBeNull();
    });

    it('removes non-host slots when above minimum', () => {
        const slots = createDefaultSlots('Pilot');
        const withOpen = addOpenSlot(slots)!;
        const removed = removeSlot(withOpen, 2);
        expect(removed).toHaveLength(2);
    });

    it('sets AI difficulty and host name', () => {
        const withAi = createDefaultSlots('Pilot');
        const hard = setSlotDifficulty(withAi, 1, 'hard');
        expect(hard[1]?.difficulty).toBe('hard');
        expect(setSlot0Name(hard, 'Barry')[0]?.name).toBe('Barry');
    });

    it('throws when every slot index is already used', () => {
        const full = [
            { slotIndex: 0, type: 'Set' as const, name: 'A' },
            { slotIndex: 1, type: 'Open' as const },
            { slotIndex: 2, type: 'Open' as const },
            { slotIndex: 3, type: 'Open' as const }
        ];
        expect(() => getNextSlotIndex(full)).toThrow('No free player slots');
    });
});
