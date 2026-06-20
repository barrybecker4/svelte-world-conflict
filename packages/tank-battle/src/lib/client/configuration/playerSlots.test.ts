import { describe, expect, it } from 'vitest';
import {
    addAISlot,
    addOpenSlot,
    createDefaultSlots,
    getNextSlotIndex,
    removeSlot
} from './playerSlots';
import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';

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

    it('adds AI as a new slot, leaving an existing open slot untouched', () => {
        const slots = createDefaultSlots('Pilot');
        const withAi = addAISlot(slots);
        expect(withAi).toHaveLength(3);
        expect(withAi?.[1]?.type).toBe('Open');
        expect(withAi?.[2]?.type).toBe('AI');
    });

    it('adds open and AI slots up to max players', () => {
        let slots = createDefaultSlots('Pilot');
        for (let i = 0; i < TANK_BATTLE_CONSTANTS.MAX_PLAYERS - 2; i++) {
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
        let slots = createDefaultSlots('Pilot');
        const withOpen = addOpenSlot(slots)!;
        const removed = removeSlot(withOpen, 2);
        expect(removed).toHaveLength(2);
    });
});
