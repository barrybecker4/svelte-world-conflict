import type { GameRecord } from '../types';
import { assignRanks, updateProgressForSlot } from '../lifecycle/playingPhase';
import { slotKey } from '../grid/keys';
import { reject, type SetCellResult } from './setCellResult';
import { ensureSlotValidation, writeCell } from './writeCell';
import { finishIfSolved } from './finishIfSolved';
import { isIncorrectGuess, isSeatFailed, recordIncorrectGuess } from './mistakes';

export function applyCompetitiveSetCell(
    game: GameRecord,
    slot: number,
    row: number,
    col: number,
    value: number,
    now: number
): SetCellResult {
    const s = game.sudoku;
    const key = slotKey(slot);
    if (!s.boardsBySlot?.[key]) return reject('Board not initialized');
    if (s.finishedAtBySlot?.[key]) return reject('You have already finished');
    if (isSeatFailed(game, slot)) return reject('You are out of guesses');

    const board = s.boardsBySlot[key]!;
    const current = board[row]![col]!;
    const solutionValue = s.solution?.[row]?.[col];

    let mistakeFlags: { mistake?: boolean; eliminated?: boolean; gameEnded?: boolean } = {};
    if (isIncorrectGuess(current, value, solutionValue)) {
        mistakeFlags = recordIncorrectGuess(game, slot, now);
    }

    const allowValidation = s.settings.allowValidation;
    const validation = allowValidation ? ensureSlotValidation(game, slot) : s.validationBySlot?.[key];
    writeCell(board, validation, row, col, value, s.solution, allowValidation);
    updateProgressForSlot(game, slot);

    if (mistakeFlags.gameEnded) {
        return {
            ok: true,
            gameEnded: true,
            mistake: mistakeFlags.mistake,
            eliminated: mistakeFlags.eliminated
        };
    }

    const solved = finishIfSolved(game, board, () => {
        s.finishedAtBySlot ??= {};
        s.finishedAtBySlot[key] = now;
        updateProgressForSlot(game, slot);
        s.winnerSlotIndex = slot;
        assignRanks(game);
    });

    return {
        ...solved,
        mistake: mistakeFlags.mistake,
        eliminated: mistakeFlags.eliminated
    };
}
