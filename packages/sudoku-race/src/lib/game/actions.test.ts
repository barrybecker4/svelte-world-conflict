import { describe, expect, it } from 'vitest';
import { createNewGameRecord, beginPlayingPhase } from './initialState';
import { applySetCell } from './actions';
import { PLAYER_COLORS } from './constants';

const settings = {
    playMode: 'competitive' as const,
    difficulty: 'easy' as const,
    gridSize: 9 as const,
    allowValidation: true,
    showValidationReasons: false,
    allowPencilMarks: true,
            allowCellNotes: false
};

function firstEmptyCell(givens: number[][]): [number, number] {
    for (let r = 0; r < givens.length; r++) {
        for (let c = 0; c < givens[r]!.length; c++) {
            if (givens[r]![c]! === 0) return [r, c];
        }
    }
    throw new Error('no empty cell');
}

function activeCompetitiveGame(overrides?: Partial<typeof settings>) {
    const game = createNewGameRecord('g1', 'Alice', 2, PLAYER_COLORS, { ...settings, ...overrides });
    game.players[1]!.name = 'Bob';
    game.status = 'ACTIVE';
    beginPlayingPhase(game, 1_000);
    return game;
}

describe('applySetCell', () => {
    it('rejects edits to given cells', () => {
        const game = activeCompetitiveGame();
        const result = applySetCell(game, 0, 0, 0, 9, Date.now());
        expect(result).toEqual({ ok: false, reason: 'Cannot edit a given cell' });
    });

    it('rejects out-of-range values', () => {
        const game = activeCompetitiveGame();
        const [row, col] = firstEmptyCell(game.sudoku.givens);
        const result = applySetCell(game, 0, row, col, 10, Date.now());
        expect(result).toEqual({ ok: false, reason: 'Invalid value' });
    });

    it('updates competitive board and progress', () => {
        const game = activeCompetitiveGame();
        const [row, col] = firstEmptyCell(game.sudoku.givens);
        const value = game.sudoku.solution![row]![col]!;
        const result = applySetCell(game, 0, row, col, value, Date.now());
        expect(result.ok).toBe(true);
        expect(game.sudoku.boardsBySlot?.['0']![row]![col]).toBe(value);
        expect(game.sudoku.progressBySlot?.['0']!.filledPercent).toBeGreaterThan(0);
    });

    it('auto-validates correct and wrong guesses when allowValidation is on', () => {
        const game = activeCompetitiveGame();
        const [row, col] = firstEmptyCell(game.sudoku.givens);
        const correct = game.sudoku.solution![row]![col]!;
        const wrong = correct === 1 ? 2 : 1;

        applySetCell(game, 0, row, col, wrong, Date.now());
        expect(game.sudoku.validationBySlot?.['0']![row]![col]).toBe('wrong');

        applySetCell(game, 0, row, col, correct, Date.now());
        expect(game.sudoku.validationBySlot?.['0']![row]![col]).toBe('correct');

        applySetCell(game, 0, row, col, 0, Date.now());
        expect(game.sudoku.validationBySlot?.['0']![row]![col]).toBe('empty');
    });

    it('does not store validation when allowValidation is off', () => {
        const game = activeCompetitiveGame({ allowValidation: false });
        const [row, col] = firstEmptyCell(game.sudoku.givens);
        const value = game.sudoku.solution![row]![col]!;
        applySetCell(game, 0, row, col, value, Date.now());
        expect(game.sudoku.validationBySlot?.['0']).toBeUndefined();
    });

    it('ends collaborative game when puzzle is solved', () => {
        const game = createNewGameRecord('g2', 'Alice', 1, PLAYER_COLORS, {
            ...settings,
            playMode: 'collaborative'
        });
        game.status = 'ACTIVE';
        beginPlayingPhase(game, 42);

        const { givens, solution } = game.sudoku;
        for (let r = 0; r < 9; r++) {
            for (let c = 0; c < 9; c++) {
                if (givens[r]![c]! === 0) {
                    applySetCell(game, 0, r, c, solution![r]![c]!, Date.now());
                }
            }
        }

        expect(game.status).toBe('COMPLETED');
        expect(game.sudoku.finishedAt).toBeDefined();
    });

    function activeCollaborativeGame(overrides?: Partial<typeof settings>) {
        const game = createNewGameRecord('g-collab', 'Alice', 2, PLAYER_COLORS, {
            ...settings,
            playMode: 'collaborative',
            ...overrides
        });
        game.players[1]!.name = 'Bob';
        game.status = 'ACTIVE';
        beginPlayingPhase(game, 100);
        return game;
    }

    it('records collaborative cell attribution with last-write credit on wrong cells', () => {
        const game = activeCollaborativeGame();
        const [row, col] = firstEmptyCell(game.sudoku.givens);
        const correct = game.sudoku.solution![row]![col]!;
        const wrong = correct === 1 ? 2 : 1;

        applySetCell(game, 0, row, col, wrong, Date.now());
        expect(game.sudoku.enteredBySlot?.[row]![col]).toBe(0);

        applySetCell(game, 1, row, col, wrong, Date.now());
        expect(game.sudoku.enteredBySlot?.[row]![col]).toBe(1);

        applySetCell(game, 1, row, col, 0, Date.now());
        expect(game.sudoku.enteredBySlot?.[row]![col]).toBe(-1);
    });

    it('rejects clear of another player\'s correct collaborative cell', () => {
        const game = activeCollaborativeGame();
        const [row, col] = firstEmptyCell(game.sudoku.givens);
        const value = game.sudoku.solution![row]![col]!;

        applySetCell(game, 0, row, col, value, Date.now());
        const result = applySetCell(game, 1, row, col, 0, Date.now());

        expect(result).toEqual({
            ok: false,
            reason: "Cannot change another player's correct cell"
        });
        expect(game.sudoku.sharedBoard?.[row]![col]).toBe(value);
        expect(game.sudoku.enteredBySlot?.[row]![col]).toBe(0);
    });

    it('rejects overwrite of another player\'s correct collaborative cell', () => {
        const game = activeCollaborativeGame();
        const [row, col] = firstEmptyCell(game.sudoku.givens);
        const value = game.sudoku.solution![row]![col]!;
        const other = value === 1 ? 2 : 1;

        applySetCell(game, 0, row, col, value, Date.now());
        const result = applySetCell(game, 1, row, col, other, Date.now());

        expect(result).toEqual({
            ok: false,
            reason: "Cannot change another player's correct cell"
        });
        expect(game.sudoku.sharedBoard?.[row]![col]).toBe(value);
        expect(game.sudoku.enteredBySlot?.[row]![col]).toBe(0);
    });

    it('allows overwrite of another player\'s wrong collaborative cell', () => {
        const game = activeCollaborativeGame();
        const [row, col] = firstEmptyCell(game.sudoku.givens);
        const correct = game.sudoku.solution![row]![col]!;
        const wrong = correct === 1 ? 2 : 1;

        applySetCell(game, 0, row, col, wrong, Date.now());
        const result = applySetCell(game, 1, row, col, correct, Date.now());

        expect(result.ok).toBe(true);
        expect(game.sudoku.sharedBoard?.[row]![col]).toBe(correct);
        expect(game.sudoku.enteredBySlot?.[row]![col]).toBe(1);
    });

    it('allows a player to clear their own correct collaborative cell', () => {
        const game = activeCollaborativeGame();
        const [row, col] = firstEmptyCell(game.sudoku.givens);
        const value = game.sudoku.solution![row]![col]!;

        applySetCell(game, 0, row, col, value, Date.now());
        const result = applySetCell(game, 0, row, col, 0, Date.now());

        expect(result.ok).toBe(true);
        expect(game.sudoku.sharedBoard?.[row]![col]).toBe(0);
        expect(game.sudoku.enteredBySlot?.[row]![col]).toBe(-1);
    });

    it('locks another player\'s correct cell when allowValidation is off', () => {
        const game = activeCollaborativeGame({ allowValidation: false });
        const [row, col] = firstEmptyCell(game.sudoku.givens);
        const value = game.sudoku.solution![row]![col]!;

        applySetCell(game, 0, row, col, value, Date.now());
        const result = applySetCell(game, 1, row, col, 0, Date.now());

        expect(result).toEqual({
            ok: false,
            reason: "Cannot change another player's correct cell"
        });
        expect(game.sudoku.sharedBoard?.[row]![col]).toBe(value);
        expect(game.sudoku.enteredBySlot?.[row]![col]).toBe(0);
    });
});
