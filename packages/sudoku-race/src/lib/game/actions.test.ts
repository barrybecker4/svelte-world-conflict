import { describe, expect, it } from 'vitest';
import { createNewGameRecord, beginPlayingPhase } from './initialState';
import { applySetCell, applyValidate } from './actions';
import { PLAYER_COLORS } from './constants';

const settings = {
    playMode: 'competitive' as const,
    difficulty: 'easy' as const,
    gridSize: 9 as const,
    allowValidation: true,
    allowPencilMarks: true
};

function firstEmptyCell(givens: number[][]): [number, number] {
    for (let r = 0; r < givens.length; r++) {
        for (let c = 0; c < givens[r]!.length; c++) {
            if (givens[r]![c]! === 0) return [r, c];
        }
    }
    throw new Error('no empty cell');
}

function activeCompetitiveGame() {
    const game = createNewGameRecord('g1', 'Alice', 2, PLAYER_COLORS, settings);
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

    it('records collaborative cell attribution with last-write credit', () => {
        const game = createNewGameRecord('g-collab', 'Alice', 2, PLAYER_COLORS, {
            ...settings,
            playMode: 'collaborative'
        });
        game.players[1]!.name = 'Bob';
        game.status = 'ACTIVE';
        beginPlayingPhase(game, 100);

        const [row, col] = firstEmptyCell(game.sudoku.givens);
        const value = game.sudoku.solution![row]![col]!;

        applySetCell(game, 0, row, col, value, Date.now());
        expect(game.sudoku.enteredBySlot?.[row]![col]).toBe(0);

        applySetCell(game, 1, row, col, value, Date.now());
        expect(game.sudoku.enteredBySlot?.[row]![col]).toBe(1);

        applySetCell(game, 1, row, col, 0, Date.now());
        expect(game.sudoku.enteredBySlot?.[row]![col]).toBe(-1);
    });
});

describe('applyValidate', () => {
    it('rejects when validation is disabled', () => {
        const game = createNewGameRecord('g3', 'Alice', 1, PLAYER_COLORS, {
            ...settings,
            allowValidation: false
        });
        game.status = 'ACTIVE';
        beginPlayingPhase(game, 1);

        const result = applyValidate(game, 0);
        expect(result).toEqual({ ok: false, reason: 'Validation is disabled for this game' });
    });

    it('stores per-slot validation in competitive mode', () => {
        const game = activeCompetitiveGame();
        const [row, col] = firstEmptyCell(game.sudoku.givens);
        const value = game.sudoku.solution![row]![col]!;
        applySetCell(game, 0, row, col, value, Date.now());
        const result = applyValidate(game, 0);
        expect(result.ok).toBe(true);
        expect(game.sudoku.validationBySlot?.['0']![row]![col]).toBe('correct');
    });
});
