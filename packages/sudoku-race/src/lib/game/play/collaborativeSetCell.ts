import type { GameRecord } from '../types';
import { reject, type SetCellResult } from './setCellResult';
import { isCorrectLockedCell } from './correctCellLock';
import { ensureSharedValidation, writeCell } from './writeCell';
import { finishIfSolved } from './finishIfSolved';
import { isIncorrectGuess, isSeatFailed, recordIncorrectGuess } from './mistakes';

export function applyCollaborativeSetCell(
    game: GameRecord,
    slot: number,
    row: number,
    col: number,
    value: number,
    now: number
): SetCellResult {
    const s = game.sudoku;
    if (!s.sharedBoard) return reject('Board not initialized');
    if (isSeatFailed(game, slot)) return reject('You are out of guesses');

    const current = s.sharedBoard[row]![col]!;
    const credited = s.enteredBySlot?.[row]?.[col] ?? -1;
    const solutionValue = s.solution?.[row]?.[col];
    if (isCorrectLockedCell(value, current, credited, slot, solutionValue)) {
        return reject("Cannot change another player's correct cell");
    }

    let mistakeFlags: { mistake?: boolean; eliminated?: boolean; gameEnded?: boolean } = {};
    if (isIncorrectGuess(current, value, solutionValue)) {
        mistakeFlags = recordIncorrectGuess(game, slot, now);
    }

    const allowValidation = s.settings.allowValidation;
    const validation = allowValidation ? ensureSharedValidation(game) : s.sharedValidation;
    writeCell(s.sharedBoard, validation, row, col, value, s.solution, allowValidation);
    if (s.enteredBySlot) {
        s.enteredBySlot[row]![col] = value !== 0 ? slot : -1;
    }

    if (mistakeFlags.gameEnded) {
        return {
            ok: true,
            gameEnded: true,
            mistake: mistakeFlags.mistake,
            eliminated: mistakeFlags.eliminated
        };
    }

    const solved = finishIfSolved(game, s.sharedBoard, () => {
        s.finishedAt = now;
    });

    return {
        ...solved,
        mistake: mistakeFlags.mistake,
        eliminated: mistakeFlags.eliminated
    };
}
