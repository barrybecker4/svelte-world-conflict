import { describe, expect, it } from 'vitest';
import {
    availablePlayerSlots,
    connectPlayerSlot,
    findSlotForClaim,
    releaseSlotSession,
    validateSlotClaim
} from './slotClaims';
import type { GameRecord } from './types';

function threePlayerGame(
    opts: { slotClaims?: Record<string, string>; connectedSlots?: Record<string, true> } = {}
): GameRecord {
    return {
        gameId: 'dnd-test',
        status: 'PAUSED',
        hostSlotIndex: 0,
        maxPlayers: 3,
        players: [
            { slotIndex: 0, name: 'Alice', color: '#f00' },
            { slotIndex: 1, name: 'Bob', color: '#00f' },
            { slotIndex: 2, name: 'Carol', color: '#0f0' }
        ],
        slotClaims: opts.slotClaims,
        connectedSlots: opts.connectedSlots,
        dnd: {
            scenarioId: 'test',
            sheets: {},
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: []
        },
        createdAt: Date.now()
    };
}

describe('slotClaims', () => {
    it('lists only disconnected human slots', () => {
        const g = threePlayerGame({
            slotClaims: { '1': 'claim-b' },
            connectedSlots: { '1': true }
        });
        expect(availablePlayerSlots(g)).toEqual([0, 2]);
    });

    it('ignores lobby claims when the browser is not connected', () => {
        const g = threePlayerGame({
            slotClaims: { '0': 'claim-a', '1': 'claim-b', '2': 'claim-c' }
        });
        expect(availablePlayerSlots(g)).toEqual([0, 1, 2]);
    });

    it('finds the slot owned by a claim id', () => {
        const g = threePlayerGame({ slotClaims: { '1': 'claim-b' } });
        expect(findSlotForClaim(g, 'claim-b')).toBe(1);
        expect(findSlotForClaim(g, 'missing')).toBeNull();
    });

    it('rejects claiming a slot actively connected by another browser', () => {
        const g = threePlayerGame({
            slotClaims: { '1': 'claim-b' },
            connectedSlots: { '1': true }
        });
        expect(validateSlotClaim(g, 1, 'claim-other')).toBe('That adventurer is already connected');
    });

    it('allows replacing a stale lobby claim when nobody is connected', () => {
        const g = threePlayerGame({ slotClaims: { '1': 'claim-b' } });
        expect(validateSlotClaim(g, 1, 'claim-other')).toBeNull();
    });

    it('allows reclaiming the same slot with the same claim id', () => {
        const g = threePlayerGame({
            slotClaims: { '1': 'claim-b' },
            connectedSlots: { '1': true }
        });
        expect(validateSlotClaim(g, 1, 'claim-b')).toBeNull();
    });

    it('rejects claiming a second character from the same browser', () => {
        const g = threePlayerGame({
            slotClaims: { '1': 'claim-b' },
            connectedSlots: { '1': true }
        });
        expect(validateSlotClaim(g, 0, 'claim-b')).toBe(
            'This browser is already connected as another adventurer'
        );
    });

    it('marks a slot connected when a player sits down', () => {
        const g = threePlayerGame();
        connectPlayerSlot(g, 0, 'claim-a');
        expect(g.slotClaims).toEqual({ '0': 'claim-a' });
        expect(g.connectedSlots).toEqual({ '0': true });
    });

    it('releases claim and connection when the browser disconnects', () => {
        const g = threePlayerGame({
            slotClaims: { '1': 'claim-b' },
            connectedSlots: { '1': true }
        });
        releaseSlotSession(g, 1);
        expect(availablePlayerSlots(g)).toEqual([0, 1, 2]);
        expect(g.slotClaims).toBeUndefined();
        expect(g.connectedSlots).toBeUndefined();
    });

    it('clears one connection without affecting other connected seats', () => {
        const g = threePlayerGame({
            slotClaims: { '0': 'claim-a', '1': 'claim-b' },
            connectedSlots: { '0': true, '1': true }
        });
        releaseSlotSession(g, 1);
        expect(availablePlayerSlots(g)).toEqual([1, 2]);
        expect(g.connectedSlots).toEqual({ '0': true });
    });
});
