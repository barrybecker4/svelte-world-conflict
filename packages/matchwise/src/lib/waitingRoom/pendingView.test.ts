import { describe, expect, it } from 'vitest';
import { createNewGameRecord } from '#lib/game/initialState.js';
import { PLAYER_COLORS } from '#lib/game/constants.js';
import { matchwiseSettingsSummary, releaseNamedSeat, toWaitingRoomPending } from './pendingView';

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
    });

    it('summarizes settings', () => {
        expect(matchwiseSettingsSummary(toWaitingRoomPending(lobby()))).toBe('first to 5 matches · nudge hints');
        expect(matchwiseSettingsSummary(null)).toBe('Default rules');
    });
});

describe('releaseNamedSeat', () => {
    it('reopens a joined seat', () => {
        const next = releaseNamedSeat(lobby(), 1, 5);
        expect(next?.players[1]?.name).toBe('');
        expect(next?.players).toHaveLength(3);
    });

    it('rejects open seats and started games', () => {
        expect(releaseNamedSeat(lobby(), 2, 5)).toBeNull();
        expect(releaseNamedSeat({ ...lobby(), status: 'ACTIVE' }, 1, 5)).toBeNull();
    });
});
