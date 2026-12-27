import { describe, expect, it } from 'vitest';
import { createPurchaseEvents } from './helpers';
import type { Player } from '#lib/game/entities/gameTypes.js';

const player: Player = {
    slotIndex: 0,
    name: 'Chief of Staff',
    color: '#ffffff',
    isAI: false,
    token: 'rocket'
};

describe('createPurchaseEvents', () => {
    it('emits a single buy-property event when the purchase does not complete a set', () => {
        const events = createPurchaseEvents(player, 0, 'Beta Spaceport', 200, { completed: false }, 5);

        expect(events).toHaveLength(1);
        expect(events[0].eventType).toBe('buy-property');
        expect(events[0].message).toContain('buys');
        expect(events[0].message).toContain('Beta Spaceport');
        expect(events[0].message).toContain('$200');
        expect(events[0].message).not.toContain('completes');
    });

    it('emits distinct buy-property and complete-set messages when a set is completed', () => {
        const events = createPurchaseEvents(
            player,
            0,
            'Beta Spaceport',
            200,
            { completed: true, setName: 'Spaceport Network' },
            5
        );

        expect(events).toHaveLength(2);
        expect(events[0].eventType).toBe('buy-property');
        expect(events[1].eventType).toBe('complete-set');

        expect(events[0].message).toContain('buys');
        expect(events[0].message).toContain('Beta Spaceport');
        expect(events[0].message).toContain('$200');
        expect(events[0].message).not.toContain('completes');

        expect(events[1].message).toContain('completes');
        expect(events[1].message).toContain('Spaceport Network');
        expect(events[1].message).not.toContain('buys');
        expect(events[0].message).not.toBe(events[1].message);
    });
});
