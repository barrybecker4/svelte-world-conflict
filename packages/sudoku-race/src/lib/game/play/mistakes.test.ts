import { describe, expect, it } from 'vitest';
import { applySetCell } from './setCell';
import { activeCollaborativeGame, activeCompetitiveGame, firstEmptyCell } from '../test/fixtures';
import { createNewGameRecord } from '../lifecycle/createGameRecord';
import { beginPlayingPhase } from '../lifecycle/playingPhase';
import { PLAYER_COLORS, type MistakeLimit } from '../constants';
import { defaultTestSettings } from '../test/fixtures';
import { isIncorrectGuess, remainingMistakes } from './mistakes';

describe('isIncorrectGuess', () => {
    it('ignores clears and unchanged values', () => {
        expect(isIncorrectGuess(2, 0, 5)).toBe(false);
        expect(isIncorrectGuess(3, 3, 5)).toBe(false);
    });

    it('counts a changed wrong digit', () => {
        expect(isIncorrectGuess(0, 2, 5)).toBe(true);
        expect(isIncorrectGuess(3, 2, 5)).toBe(true);
        expect(isIncorrectGuess(0, 5, 5)).toBe(false);
    });
});

describe('mistake limit', () => {
    it('counts mistakes and leaves remaining when under limit', () => {
        const game = activeCompetitiveGame({ mistakeLimit: 5 });
        const [row, col] = firstEmptyCell(game.sudoku.givens);
        const correct = game.sudoku.solution![row]![col]!;
        const wrong = correct === 1 ? 2 : 1;

        const result = applySetCell(game, 0, row, col, wrong, Date.now());
        expect(result.ok).toBe(true);
        expect(result.mistake).toBe(true);
        expect(result.eliminated).toBeUndefined();
        expect(game.sudoku.mistakesBySlot?.['0']).toBe(1);
        expect(remainingMistakes(game, 0)).toBe(4);
        expect(game.status).toBe('ACTIVE');
    });

    it('does not count when mistakeLimit is unlimited', () => {
        const game = activeCompetitiveGame({ mistakeLimit: 0 });
        const [row, col] = firstEmptyCell(game.sudoku.givens);
        const correct = game.sudoku.solution![row]![col]!;
        const wrong = correct === 1 ? 2 : 1;

        const result = applySetCell(game, 0, row, col, wrong, Date.now());
        expect(result.mistake).toBe(true);
        expect(result.eliminated).toBeUndefined();
        expect(game.sudoku.failedAtBySlot?.['0']).toBeUndefined();
        expect(remainingMistakes(game, 0)).toBeNull();
        expect(game.status).toBe('ACTIVE');
    });

    it('eliminates a seat at the limit without ending the race for others', () => {
        const game = activeCompetitiveGame({ mistakeLimit: 2 as MistakeLimit });
        const [r1, c1] = firstEmptyCell(game.sudoku.givens);
        const correct1 = game.sudoku.solution![r1]![c1]!;
        const wrong1 = correct1 === 1 ? 2 : 1;

        applySetCell(game, 0, r1, c1, wrong1, 1000);

        let r2 = r1;
        let c2 = c1;
        for (let r = 0; r < 9; r++) {
            for (let c = 0; c < 9; c++) {
                if (game.sudoku.givens[r]![c]! === 0 && (r !== r1 || c !== c1)) {
                    r2 = r;
                    c2 = c;
                    break;
                }
            }
            if (r2 !== r1 || c2 !== c1) break;
        }
        const correct2 = game.sudoku.solution![r2]![c2]!;
        const wrong2 = correct2 === 1 ? 2 : 1;

        const result = applySetCell(game, 0, r2, c2, wrong2, 2000);
        expect(result.eliminated).toBe(true);
        expect(result.gameEnded).toBeUndefined();
        expect(game.sudoku.failedAtBySlot?.['0']).toBe(2000);
        expect(game.status).toBe('ACTIVE');

        const blocked = applySetCell(game, 0, r1, c1, correct1, 3000);
        expect(blocked).toEqual({ ok: false, reason: 'You are out of guesses' });

        const [br, bc] = firstEmptyCell(game.sudoku.givens);
        const bobCorrect = game.sudoku.solution![br]![bc]!;
        const bobOk = applySetCell(game, 1, br, bc, bobCorrect, 4000);
        expect(bobOk.ok).toBe(true);
        expect(game.status).toBe('ACTIVE');
    });

    it('ends the game when every occupied seat is eliminated', () => {
        const game = createNewGameRecord('solo-fail', 'Alice', 1, PLAYER_COLORS, {
            ...defaultTestSettings,
            mistakeLimit: 1 as MistakeLimit
        });
        game.status = 'ACTIVE';
        beginPlayingPhase(game, 42);

        const [row, col] = firstEmptyCell(game.sudoku.givens);
        const correct = game.sudoku.solution![row]![col]!;
        const wrong = correct === 1 ? 2 : 1;
        const result = applySetCell(game, 0, row, col, wrong, 5000);

        expect(result.gameEnded).toBe(true);
        expect(result.eliminated).toBe(true);
        expect(game.status).toBe('COMPLETED');
        expect(game.sudoku.phase).toBe('RESULTS');
        expect(game.sudoku.winnerSlotIndex).toBeUndefined();
    });

    it('ends collaborative game when all seats fail', () => {
        const game = activeCollaborativeGame({ mistakeLimit: 1 as MistakeLimit });
        const [row, col] = firstEmptyCell(game.sudoku.givens);
        const correct = game.sudoku.solution![row]![col]!;
        const wrong = correct === 1 ? 2 : 1;

        applySetCell(game, 0, row, col, wrong, 1000);
        expect(game.status).toBe('ACTIVE');
        expect(game.sudoku.failedAtBySlot?.['0']).toBe(1000);

        const [r2, c2] = firstEmptyCell(game.sudoku.sharedBoard!);
        const correct2 = game.sudoku.solution![r2]![c2]!;
        const wrong2 = correct2 === 1 ? 2 : 1;
        const result = applySetCell(game, 1, r2, c2, wrong2, 2000);

        expect(result.gameEnded).toBe(true);
        expect(game.status).toBe('COMPLETED');
        expect(game.sudoku.finishedAt).toBeUndefined();
    });

    it('does not count clearing a cell as a mistake', () => {
        const game = activeCompetitiveGame({ mistakeLimit: 5 });
        const [row, col] = firstEmptyCell(game.sudoku.givens);
        const correct = game.sudoku.solution![row]![col]!;
        const wrong = correct === 1 ? 2 : 1;

        applySetCell(game, 0, row, col, wrong, 1);
        applySetCell(game, 0, row, col, 0, 2);
        expect(game.sudoku.mistakesBySlot?.['0']).toBe(1);
    });
});
