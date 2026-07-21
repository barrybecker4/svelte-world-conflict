import type { GameRecord } from '../types';
import { reject, type SetCellResult } from './setCellResult';
import { isCorrectLockedCell } from './correctCellLock';
import { ensureSharedValidation, writeCell } from './writeCell';
import { finishIfSolved } from './finishIfSolved';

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

    const current = s.sharedBoard[row]![col]!;
    const credited = s.enteredBySlot?.[row]?.[col] ?? -1;
    const solutionValue = s.solution?.[row]?.[col];
    if (isCorrectLockedCell(value, current, credited, slot, solutionValue)) {
        return reject("Cannot change another player's correct cell");
    }

    const allowValidation = s.settings.allowValidation;
    const validation = allowValidation ? ensureSharedValidation(game) : s.sharedValidation;
    writeCell(s.sharedBoard, validation, row, col, value, s.solution, allowValidation);
    if (s.enteredBySlot) {
        s.enteredBySlot[row]![col] = value !== 0 ? slot : -1;
    }
    return finishIfSolved(game, s.sharedBoard, () => {
        s.finishedAt = now;
    });
}
