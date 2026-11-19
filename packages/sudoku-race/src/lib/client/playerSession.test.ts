import { describe, it, expect } from 'vitest';
import { createNewGameRecord } from '#lib/game/lifecycle/createGameRecord.js';
import { activateGameFromLobby } from '#lib/game/lifecycle/startFromLobby.js';
import { PLAYER_COLORS } from '#lib/game/constants.js';
import { canEditBoard } from './playerSession';

describe('playerSession helpers', () => {
    const settings = {
        playMode: 'competitive' as const,
        difficulty: 'easy' as const,
        gridSize: 9 as const,
        allowValidation: true,
        showValidationReasons: false,
        allowPencilMarks: true,
            allowCellNotes: false
    };
    const game = createNewGameRecord('sudoku-session', 'Host', 2, PLAYER_COLORS, settings);
    activateGameFromLobby(game, 1_000_000);

    it('allows edits during active playing phase', () => {
        expect(canEditBoard(game, 0)).toBe(true);
        expect(canEditBoard(game, null)).toBe(false);
        game.sudoku.phase = 'RESULTS';
        expect(canEditBoard(game, 0)).toBe(false);
    });

    it('blocks edits when the seat is out of guesses', () => {
        const active = createNewGameRecord('sudoku-fail', 'Host', 2, PLAYER_COLORS, settings);
        activateGameFromLobby(active, 1_000_000);
        active.sudoku.failedAtBySlot = { '0': Date.now() };
        expect(canEditBoard(active, 0)).toBe(false);
        expect(canEditBoard(active, 1)).toBe(true);
    });
});
