import { describe, expect, it } from 'vitest';
import { countSeatedPlayers, countUnfilledOpenSlots } from './pendingSlotUtils';

describe('pendingSlotUtils', () => {
    const hostOpenOpenDisabled = [
        { type: 'Set' as const, slotIndex: 0, name: 'Host' },
        { type: 'Open' as const, slotIndex: 1 },
        { type: 'Open' as const, slotIndex: 2 },
        { type: 'Disabled' as const, slotIndex: 3 }
    ];

    it('counts one open slot after host and first joiner', () => {
        const players = [
            { slotIndex: 0, name: 'Host' },
            { slotIndex: 1, name: 'Joiner' }
        ];

        expect(countSeatedPlayers(hostOpenOpenDisabled, players)).toBe(2);
        expect(countUnfilledOpenSlots(hostOpenOpenDisabled, players)).toBe(1);
    });

    it('counts zero open slots when both open seats are filled', () => {
        const players = [
            { slotIndex: 0, name: 'Host' },
            { slotIndex: 1, name: 'Joiner' },
            { slotIndex: 2, name: 'Joiner2' }
        ];

        expect(countUnfilledOpenSlots(hostOpenOpenDisabled, players)).toBe(0);
    });

    it('does not treat Disabled as a seated player', () => {
        const players = [{ slotIndex: 0, name: 'Host' }];

        expect(countSeatedPlayers(hostOpenOpenDisabled, players)).toBe(1);
    });
});
