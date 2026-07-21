import { describe, expect, it } from 'vitest';
import { createNewGameRecord, beginPlayingPhase } from './initialState';
import { redactGameForApi } from './redact';
import { applySetCell } from './actions';
import { PLAYER_COLORS } from './constants';

function firstEmptyCell(givens: number[][]): [number, number] {
    for (let r = 0; r < givens.length; r++) {
        for (let c = 0; c < givens[r]!.length; c++) {
            if (givens[r]![c] === 0) return [r, c];
        }
    }
    throw new Error('no empty cell');
}

describe('redact', () => {
    it('hides opponent boards in competitive play', () => {
        let game = createNewGameRecord('g1', 'Alice', 2, PLAYER_COLORS, {
            playMode: 'competitive',
            difficulty: 'easy',
            gridSize: 9,
            allowValidation: true,
            showValidationReasons: false,
            allowPencilMarks: true,
            allowCellNotes: false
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
            allowPencilMarks: false,
            allowCellNotes: false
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
            allowPencilMarks: true,
            allowCellNotes: false
        });
        game.players[1]!.name = 'Bob';
        game.status = 'ACTIVE';
        beginPlayingPhase(game, Date.now());

        const redacted = redactGameForApi(game, 0);
        expect(redacted.sudoku.myBoard).toBe(redacted.sudoku.sharedBoard);
        expect(redacted.sudoku.enteredBySlot).toBeDefined();
        expect(redacted.sudoku.contributionBySlot).toBeDefined();
        expect(redacted.sudoku.solution).toBeUndefined();
    });

    it('hides collaborative wrongs from peers but not the placer', () => {
        let game = createNewGameRecord('g1', 'Alice', 2, PLAYER_COLORS, {
            playMode: 'collaborative',
            difficulty: 'easy',
            gridSize: 9,
            allowValidation: true,
            showValidationReasons: false,
            allowPencilMarks: true,
            allowCellNotes: false
        });
        game.players[1]!.name = 'Bob';
        game.status = 'ACTIVE';
        beginPlayingPhase(game, Date.now());

        const [row, col] = firstEmptyCell(game.sudoku.givens);
        const correct = game.sudoku.solution![row]![col]!;
        const wrong = correct === 1 ? 2 : 1;

        applySetCell(game, 0, row, col, wrong, Date.now());
        expect(game.sudoku.sharedValidation?.[row]![col]).toBe('wrong');
        expect(game.sudoku.sharedBoard?.[row]![col]).toBe(wrong);

        const forAlice = redactGameForApi(game, 0);
        expect(forAlice.sudoku.sharedBoard?.[row]![col]).toBe(wrong);
        expect(forAlice.sudoku.sharedValidation?.[row]![col]).toBe('wrong');
        expect(forAlice.sudoku.enteredBySlot?.[row]![col]).toBe(0);

        const forBob = redactGameForApi(game, 1);
        expect(forBob.sudoku.sharedBoard?.[row]![col]).toBe(0);
        expect(forBob.sudoku.sharedValidation?.[row]![col]).toBe('empty');
        expect(forBob.sudoku.enteredBySlot?.[row]![col]).toBe(-1);

        // Server state unchanged
        expect(game.sudoku.sharedBoard?.[row]![col]).toBe(wrong);
        expect(game.sudoku.enteredBySlot?.[row]![col]).toBe(0);
    });

    it('shares correct collaborative cells and contribution % for all seats', () => {
        let game = createNewGameRecord('g1', 'Alice', 2, PLAYER_COLORS, {
            playMode: 'collaborative',
            difficulty: 'easy',
            gridSize: 9,
            allowValidation: true,
            showValidationReasons: false,
            allowPencilMarks: true,
            allowCellNotes: false
        });
        game.players[1]!.name = 'Bob';
        game.status = 'ACTIVE';
        beginPlayingPhase(game, Date.now());

        const [row, col] = firstEmptyCell(game.sudoku.givens);
        const correct = game.sudoku.solution![row]![col]!;
        applySetCell(game, 0, row, col, correct, Date.now());

        const forAlice = redactGameForApi(game, 0);
        const forBob = redactGameForApi(game, 1);

        expect(forAlice.sudoku.sharedBoard?.[row]![col]).toBe(correct);
        expect(forBob.sudoku.sharedBoard?.[row]![col]).toBe(correct);
        expect(forAlice.sudoku.contributionBySlot?.['0']?.cellCount).toBe(1);
        expect(forBob.sudoku.contributionBySlot?.['0']?.cellCount).toBe(1);
        expect(forAlice.sudoku.contributionBySlot?.['0']?.percent).toBe(
            forBob.sudoku.contributionBySlot?.['0']?.percent
        );
    });

    it('does not hide wrongs when validation is off', () => {
        let game = createNewGameRecord('g1', 'Alice', 2, PLAYER_COLORS, {
            playMode: 'collaborative',
            difficulty: 'easy',
            gridSize: 9,
            allowValidation: false,
            showValidationReasons: false,
            allowPencilMarks: true,
            allowCellNotes: false
        });
        game.players[1]!.name = 'Bob';
        game.status = 'ACTIVE';
        beginPlayingPhase(game, Date.now());

        const [row, col] = firstEmptyCell(game.sudoku.givens);
        const correct = game.sudoku.solution![row]![col]!;
        const wrong = correct === 1 ? 2 : 1;
        applySetCell(game, 0, row, col, wrong, Date.now());

        const forBob = redactGameForApi(game, 1);
        expect(forBob.sudoku.sharedBoard?.[row]![col]).toBe(wrong);
        expect(forBob.sudoku.enteredBySlot?.[row]![col]).toBe(0);
    });
});
