import { describe, expect, it } from 'vitest';
import { findFreeOpenSlot } from './slotUtils';

// Mirrors production lobby wc-ec6cb0ffded1: host (Set), AI, Open slot 2 taken by Researcher, Open slot 3 free.
const lobby = {
    players: [
        { slotIndex: 1, name: 'Crimson', isAI: true },
        { slotIndex: 2, name: 'Researcher', isAI: false }
    ],
    pendingConfiguration: {
        playerSlots: [
            { slotIndex: 0, type: 'Set', name: 'ChiefOfStaff' },
            { slotIndex: 1, type: 'AI', name: 'Crimson' },
            { slotIndex: 2, type: 'Open', name: 'Amber' },
            { slotIndex: 3, type: 'Open', name: 'Lavender' }
        ]
    }
};

describe('findFreeOpenSlot', () => {
    it('skips Open slots that are already occupied', () => {
        expect(findFreeOpenSlot(lobby)?.slotIndex).toBe(3);
    });

    it('returns undefined when every Open slot is taken', () => {
        const full = { ...lobby, players: [...lobby.players, { slotIndex: 3, name: 'Strategizer' }] };
        expect(findFreeOpenSlot(full)).toBeUndefined();
    });

    it('returns undefined without a pending configuration', () => {
        expect(findFreeOpenSlot({ players: [] })).toBeUndefined();
    });
});
