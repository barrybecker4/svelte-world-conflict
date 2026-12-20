import { describe, expect, it } from 'vitest';
import { createNewGameRecord } from '#lib/game/initialState.js';
import { PLAYER_COLORS } from '#lib/game/constants.js';
import { releasePendingNamedSeat } from 'multiplayer-framework/server';
import { matchwiseSettingsSummary, toWaitingRoomPending } from './pendingView';

function lobby(maxPlayers = 3) {
    const game = createNewGameRecord('g1', 'Host', maxPlayers, PLAYER_COLORS, {
        endCondition: 'firstToN',
        firstToN: 5,
        hintLevel: 'nudge'
    });
    game.players[1] = { ...game.players[1]!, name: 'Guest' };
    return game;
}

describe('toWaitingRoomPending', () => {
    it('marks host, joined, and open seats', () => {
        const pending = toWaitingRoomPending(lobby());
        expect(pending.pendingConfiguration.playerSlots.map(s => s.type)).toEqual(['Set', 'Human', 'Open']);
        expect(pending.players.map(p => p.name)).toEqual(['Host', 'Guest']);
        expect(pending.roomCode).toBeUndefined();
    });

    it('keeps the public room code on the waiting-room view', () => {
        const pending = toWaitingRoomPending({ ...lobby(), roomCode: 'WXYZ' });
        expect(pending.roomCode).toBe('WXYZ');
    });

    it('summarizes settings', () => {
        expect(matchwiseSettingsSummary(toWaitingRoomPending(lobby()))).toBe('first to 5 matches · nudge hints');
        expect(matchwiseSettingsSummary(null)).toBe('Default rules');
    });
});

describe('releasePendingNamedSeat', () => {
    it('reopens the host seat and shows the surviving guest as host', () => {
        const result = releasePendingNamedSeat(lobby(), 0);
        expect(result.kind).toBe('update');
        if (result.kind !== 'update') return;
        const view = toWaitingRoomPending(result.game);
        expect(view.hostSlotIndex).toBe(1);
        expect(view.pendingConfiguration.playerSlots.map(s => s.type)).toEqual(['Open', 'Set', 'Open']);
    });

    it('rejects open seats and started games', () => {
        expect(releasePendingNamedSeat(lobby(), 2).kind).toBe('invalid');
        expect(releasePendingNamedSeat({ ...lobby(), status: 'ACTIVE' }, 1).kind).toBe('invalid');
    });
});
