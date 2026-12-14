import { describe, expect, it } from 'vitest';
import { buildPartyOpenSeatSlots, pickNewestJoinableLobby } from './partyStart';

describe('pickNewestJoinableLobby', () => {
    it('returns null when empty or all full', () => {
        expect(pickNewestJoinableLobby([])).toBeNull();
        expect(
            pickNewestJoinableLobby([
                { gameId: 'a', createdAt: 2, playerCount: 4, maxPlayers: 4 },
                { gameId: 'b', createdAt: 1, playerCount: 6, maxPlayers: 6 }
            ])
        ).toBeNull();
    });

    it('picks the newest lobby with open seats', () => {
        const picked = pickNewestJoinableLobby([
            { gameId: 'old', createdAt: 10, playerCount: 1, maxPlayers: 6 },
            { gameId: 'full', createdAt: 30, playerCount: 6, maxPlayers: 6 },
            { gameId: 'new', createdAt: 20, playerCount: 2, maxPlayers: 6 }
        ]);
        expect(picked?.gameId).toBe('new');
    });
});

describe('buildPartyOpenSeatSlots', () => {
    it('places the host in seat 0 and opens the rest', () => {
        expect(buildPartyOpenSeatSlots(4, 'Ada')).toEqual([
            { slotIndex: 0, type: 'Set', name: 'Ada' },
            { slotIndex: 1, type: 'Open' },
            { slotIndex: 2, type: 'Open' },
            { slotIndex: 3, type: 'Open' }
        ]);
    });
});
