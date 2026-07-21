import { describe, expect, it } from 'vitest';
import { applySetCell } from './setCell';
import { createNewGameRecord } from '../lifecycle/createGameRecord';
import { beginPlayingPhase } from '../lifecycle/playingPhase';
import { PLAYER_COLORS } from '../constants';
import {
    activeCollaborativeGame,
    activeCompetitiveGame,
    defaultTestSettings,
    fillBoardFromSolution,
    firstEmptyCell
} from '../test/fixtures';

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
            ...defaultTestSettings,
            playMode: 'collaborative'
        });
        game.status = 'ACTIVE';
        beginPlayingPhase(game, 42);

        const { givens, solution } = game.sudoku;
        fillBoardFromSolution(
            (slot, row, col, value, now) => applySetCell(game, slot, row, col, value, now),
            givens,
            solution!,
            0
        );

        expect(game.status).toBe('COMPLETED');
        expect(game.sudoku.finishedAt).toBeDefined();
    });

    it('ends competitive race with winner and rank when puzzle is solved', () => {
        const game = activeCompetitiveGame();
        const { givens, solution } = game.sudoku;
        const now = 5_000;

        fillBoardFromSolution(
            (slot, row, col, value, t) => applySetCell(game, slot, row, col, value, t),
            givens,
            solution!,
            0,
            now
        );

        expect(game.status).toBe('COMPLETED');
        expect(game.sudoku.winnerSlotIndex).toBe(0);
        expect(game.sudoku.finishedAtBySlot?.['0']).toBe(now);
        expect(game.sudoku.progressBySlot?.['0']?.rank).toBe(1);
        expect(game.sudoku.progressBySlot?.['0']?.finished).toBe(true);
    });

    it('rejects further edits after a competitive player has finished', () => {
        const game = activeCompetitiveGame();
        const { givens, solution } = game.sudoku;
        const now = 5_000;

        fillBoardFromSolution(
            (slot, row, col, value, t) => applySetCell(game, slot, row, col, value, t),
            givens,
            solution!,
            0,
            now
        );

        // Game is COMPLETED so phase guard fires first; simulate post-finish ACTIVE race seat.
        game.status = 'ACTIVE';
        game.sudoku.phase = 'PLAYING';
        const [row, col] = firstEmptyCell(givens);
        const result = applySetCell(game, 0, row, col, 0, now + 1);
        expect(result).toEqual({ ok: false, reason: 'You have already finished' });
    });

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

    it("rejects clear of another player's correct collaborative cell", () => {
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

    it("rejects overwrite of another player's correct collaborative cell", () => {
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

    it("allows overwrite of another player's wrong collaborative cell", () => {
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

    it("locks another player's correct cell when allowValidation is off", () => {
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
