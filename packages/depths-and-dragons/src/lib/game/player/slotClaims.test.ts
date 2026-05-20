import { describe, expect, it } from 'vitest';
import {
    availablePlayerSlots,
    connectPlayerSlot,
    findSlotForClaim,
    isSlotConnected,
    pruneStaleConnections,
    releaseSlotPresence,
    releaseSlotSession,
    validateSlotClaim
} from './slotClaims';
import type { GameRecord } from '../types';

function threePlayerGame(
    opts: {
        slotClaims?: Record<string, string>;
        connectedSlots?: Record<string, true>;
        connectedAt?: Record<string, number>;
    } = {}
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
        connectedAt: opts.connectedAt,
        dnd: {
            scenarioId: 'test',
            sheets: {},
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: []
        },
        createdAt: Date.now()
    };
}

function liveConnection(slot: number): { connectedSlots: Record<string, true>; connectedAt: Record<string, number> } {
    return {
        connectedSlots: { [String(slot)]: true },
        connectedAt: { [String(slot)]: Date.now() }
    };
}

describe('slotClaims', () => {
    it('lists only disconnected human slots', () => {
        const g = threePlayerGame({
            slotClaims: { '1': 'claim-b' },
            ...liveConnection(1)
        });
        expect(availablePlayerSlots(g)).toEqual([0, 2]);
    });

    it('treats connected flags without a heartbeat as stale', () => {
        const g = threePlayerGame({
            slotClaims: { '0': 'claim-a', '1': 'claim-b', '2': 'claim-c' },
            connectedSlots: { '0': true, '1': true, '2': true }
        });
        expect(availablePlayerSlots(g)).toEqual([0, 1, 2]);
        expect(pruneStaleConnections(g)).toBe(true);
        expect(g.connectedSlots).toBeUndefined();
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
            ...liveConnection(1)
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
            ...liveConnection(1)
        });
        expect(validateSlotClaim(g, 1, 'claim-b')).toBeNull();
    });

    it('rejects claiming a second character from the same browser', () => {
        const g = threePlayerGame({
            slotClaims: { '1': 'claim-b' },
            ...liveConnection(1)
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
        expect(isSlotConnected(g, 0)).toBe(true);
    });

    it('releases presence but keeps the claim when the browser disconnects', () => {
        const g = threePlayerGame({
            slotClaims: { '1': 'claim-b' },
            ...liveConnection(1)
        });
        releaseSlotPresence(g, 1);
        expect(availablePlayerSlots(g)).toEqual([0, 1, 2]);
        expect(g.slotClaims).toEqual({ '1': 'claim-b' });
        expect(g.connectedSlots).toBeUndefined();
    });

    it('releases claim and connection when the session is fully released', () => {
        const g = threePlayerGame({
            slotClaims: { '1': 'claim-b' },
            ...liveConnection(1)
        });
        releaseSlotSession(g, 1);
        expect(availablePlayerSlots(g)).toEqual([0, 1, 2]);
        expect(g.slotClaims).toBeUndefined();
        expect(g.connectedSlots).toBeUndefined();
    });

    it('clears one connection without affecting other connected seats', () => {
        const g = threePlayerGame({
            slotClaims: { '0': 'claim-a', '1': 'claim-b' },
            connectedSlots: { '0': true, '1': true },
            connectedAt: { '0': Date.now(), '1': Date.now() }
        });
        releaseSlotPresence(g, 1);
        expect(availablePlayerSlots(g)).toEqual([1, 2]);
        expect(g.connectedSlots).toEqual({ '0': true });
    });
});
