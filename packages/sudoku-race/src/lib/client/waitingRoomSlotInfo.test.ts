import { describe, it, expect } from 'vitest';
import { createNewGameRecord } from '#lib/game/lifecycle/createGameRecord.js';
import { PLAYER_COLORS } from '#lib/game/constants.js';
import { getWaitingRoomSlotInfo } from 'shared-ui';

const defaultSettings = {
    playMode: 'competitive' as const,
    difficulty: 'easy' as const,
    gridSize: 9 as const,
    allowValidation: true,
    showValidationReasons: false,
    allowPencilMarks: true,
            allowCellNotes: false
};

describe('getWaitingRoomSlotInfo', () => {
    const game = createNewGameRecord('sudoku-test', 'Alice', 2, PLAYER_COLORS, defaultSettings);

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
