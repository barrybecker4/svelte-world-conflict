import { describe, expect, it, vi } from 'vitest';
import {
    fillRemainingSlotsWithAI,
    leavePendingGame,
    pendingHost,
    removePlayerFromPendingGame,
    restoreMissingSetSlotPlayers,
    validatePendingLeaveIdentity
} from './pendingRoster';
import type { GameRecord } from '#lib/server/storage/GameStorage.js';
import { WebSocketNotifications } from '#lib/server/websocket/WebSocketNotifier.js';

vi.mock('#lib/server/websocket/WebSocketNotifier.js', () => ({
    WebSocketNotifications: { gameUpdate: vi.fn(), lobbyGameRemoved: vi.fn() }
}));

const host = { slotIndex: 0, name: 'ChiefOfStaff', color: '#9d9', isAI: false, userId: 'u-host' };
const crimson = { slotIndex: 1, name: 'Crimson', color: '#f88', isAI: true };
const researcher = { slotIndex: 2, name: 'Researcher', color: '#ffe680', isAI: false, userId: null };

/** Mirrors the live wc-ec6cb0ffded1 lobby: Set host, AI, two Open slots. */
function lobby(players: any[], overrides: Partial<GameRecord> = {}): GameRecord {
    return {
        gameId: 'wc-test',
        status: 'PENDING',
        players,
        worldConflictState: { players: [host, crimson] },
        pendingConfiguration: {
            playerSlots: [
                { slotIndex: 0, type: 'Set', customName: 'ChiefOfStaff', name: 'ChiefOfStaff' },
                { slotIndex: 1, type: 'AI', customName: '' },
                { slotIndex: 2, type: 'Open', customName: '' },
                { slotIndex: 3, type: 'Open', customName: '' }
            ],
            settings: { aiDifficulty: 'Nice' }
        },
        ...overrides
    } as unknown as GameRecord;
}

describe('fillRemainingSlotsWithAI', () => {
    it('keeps joined players and fills only unoccupied Open slots', () => {
        const roster = fillRemainingSlotsWithAI(lobby([host, crimson, researcher]), 'Nice');
        expect(roster.map(p => [p.slotIndex, p.name, p.isAI])).toEqual([
            [0, 'ChiefOfStaff', false],
            [1, 'Crimson', true],
            [2, 'Researcher', false],
            [3, 'Lavender', true]
        ]);
    });

    it('restores a host missing from players instead of starting without them (wc-ec6cb0ffded1)', () => {
        const roster = fillRemainingSlotsWithAI(lobby([crimson, researcher]), 'Nice');
        const seat0 = roster.find(p => p.slotIndex === 0);
        expect(seat0).toMatchObject({ name: 'ChiefOfStaff', isAI: false, userId: 'u-host' });
        expect(roster).toHaveLength(4);
        expect(roster.filter(p => p.slotIndex === 0)).toHaveLength(1);
    });

    it('restores the host from the Set slot name when no creation roster exists', () => {
        const game = lobby([crimson], { worldConflictState: undefined } as Partial<GameRecord>);
        const restored = restoreMissingSetSlotPlayers(game, game.players);
        expect(restored[0]).toMatchObject({ slotIndex: 0, name: 'ChiefOfStaff', isAI: false });
    });

    it('does not resurrect a host who left (slot reopened) and gives the slot to AI', () => {
        const afterLeave = removePlayerFromPendingGame(lobby([host, crimson, researcher]), 0);
        const roster = fillRemainingSlotsWithAI(afterLeave, 'Nice');
        expect(roster.find(p => p.slotIndex === 0)).toMatchObject({ isAI: true });
        expect(roster.some(p => p.name === 'ChiefOfStaff')).toBe(false);
    });
});

describe('removePlayerFromPendingGame', () => {
    it('removes a joiner without touching other seats or slot config', () => {
        const game = lobby([host, crimson, researcher]);
        const updated = removePlayerFromPendingGame(game, 2);
        expect(updated.players.map(p => p.slotIndex)).toEqual([0, 1]);
        expect(updated.pendingConfiguration).toEqual(game.pendingConfiguration);
    });

    it("reopens the host's Set slot when the host leaves", () => {
        const updated = removePlayerFromPendingGame(lobby([host, crimson, researcher]), 0);
        expect(updated.players.map(p => p.slotIndex)).toEqual([1, 2]);
        expect(updated.pendingConfiguration?.playerSlots?.[0]).toMatchObject({ type: 'Open', customName: '' });
        expect(pendingHost(updated)).toMatchObject({ slotIndex: 2, name: 'Researcher' });
        updated.players.unshift({ ...host, name: 'New player' });
        expect(pendingHost(updated)?.slotIndex).toBe(2);
    });

    it('closes on the last human leaving and notifies both channels', async () => {
        const storage = { deleteGame: vi.fn() };
        const res = await leavePendingGame(storage as never, lobby([host, crimson]), host);
        expect(await res.json()).toMatchObject({ gameDeleted: true });
        expect(WebSocketNotifications.lobbyGameRemoved).toHaveBeenCalledWith('wc-test');
        expect(WebSocketNotifications.gameUpdate).toHaveBeenCalledWith('wc-test', expect.objectContaining({ status: 'COMPLETED' }));
    });
});

describe('validatePendingLeaveIdentity', () => {
    it('allows matching names and legacy requests without a name', () => {
        expect(validatePendingLeaveIdentity(host as any, 'chiefofstaff')).toBeNull();
        expect(validatePendingLeaveIdentity(host as any, undefined)).toBeNull();
    });

    it('rejects a leave for slot 0 sent by someone else', () => {
        expect(validatePendingLeaveIdentity(host as any, 'Strategizer')).toMatch(/belongs to ChiefOfStaff/);
    });
});
