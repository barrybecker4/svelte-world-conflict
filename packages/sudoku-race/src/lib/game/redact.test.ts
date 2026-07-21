import { describe, expect, it } from 'vitest';
import { createNewGameRecord, beginPlayingPhase } from './initialState';
import { redactGameForApi } from './redact';
import { PLAYER_COLORS } from './constants';

describe('redact', () => {
    it('hides opponent boards in competitive play', () => {
        let game = createNewGameRecord('g1', 'Alice', 2, PLAYER_COLORS, {
            playMode: 'competitive',
            difficulty: 'easy',
            gridSize: 9,
            allowValidation: true,
            showValidationReasons: false,
            allowPencilMarks: true
        });
        game.players[1]!.name = 'Bob';
        game.status = 'ACTIVE';
        beginPlayingPhase(game, Date.now());

        const forAlice = redactGameForApi(game, 0);
        expect(forAlice.sudoku.myBoard).toBeDefined();
        expect(forAlice.sudoku.boardsBySlot?.['1']).toBeNull();
        expect(forAlice.sudoku.solution).toBeUndefined();
    });

    it('reveals solution in results', () => {
        let game = createNewGameRecord('g1', 'Alice', 1, PLAYER_COLORS, {
            playMode: 'competitive',
            difficulty: 'easy',
            gridSize: 9,
            allowValidation: true,
            showValidationReasons: false,
            allowPencilMarks: false
        });
        beginPlayingPhase(game, Date.now());
        game.status = 'COMPLETED';
        game.sudoku.phase = 'RESULTS';

        const redacted = redactGameForApi(game, 0);
        expect(redacted.sudoku.solution).toBeDefined();
    });

    it('exposes shared board in collaborative play', () => {
        let game = createNewGameRecord('g1', 'Alice', 2, PLAYER_COLORS, {
            playMode: 'collaborative',
            difficulty: 'easy',
            gridSize: 9,
            allowValidation: true,
            showValidationReasons: false,
            allowPencilMarks: true
        });
        game.players[1]!.name = 'Bob';
        game.status = 'ACTIVE';
        beginPlayingPhase(game, Date.now());

        const redacted = redactGameForApi(game, 0);
        expect(redacted.sudoku.myBoard).toBe(redacted.sudoku.sharedBoard);
        expect(redacted.sudoku.enteredBySlot).toBeDefined();
        expect(redacted.sudoku.solution).toBeUndefined();
    });
});
