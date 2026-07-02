import { describe, it, expect } from 'vitest';
import { createNewGameRecord } from '$lib/game/initialState';
import { PLAYER_COLORS } from '$lib/game/constants';
import { getWaitingRoomSlotInfo } from './waitingRoomSlotInfo';

describe('getWaitingRoomSlotInfo', () => {
    const game = createNewGameRecord('boggle-test', 'Alice', 2, PLAYER_COLORS, 180_000);

    it('returns disabled when game is null', () => {
        expect(getWaitingRoomSlotInfo(null, 0, null).type).toBe('disabled');
    });

    it('marks empty slots as open', () => {
        expect(getWaitingRoomSlotInfo(game, 1, 0)).toMatchObject({
            type: 'open',
            name: 'Empty',
            isCurrentPlayer: false
        });
    });

    it('marks host as creator and guest as taken', () => {
        game.players[1] = { ...game.players[1]!, name: 'Bob' };
        expect(getWaitingRoomSlotInfo(game, 0, 0)).toMatchObject({
            type: 'creator',
            name: 'Alice',
            isCurrentPlayer: true
        });
        expect(getWaitingRoomSlotInfo(game, 1, 0)).toMatchObject({
            type: 'taken',
            name: 'Bob',
            isCurrentPlayer: false
        });
    });
});
