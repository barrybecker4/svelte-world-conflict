import type { GameRecord } from '../types';
import { assignRanks, updateProgressForSlot } from '../lifecycle/playingPhase';
import { slotKey } from '../grid/keys';
import { reject, type SetCellResult } from './setCellResult';
import { ensureSlotValidation, writeCell } from './writeCell';
import { finishIfSolved } from './finishIfSolved';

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

    const board = s.boardsBySlot[key]!;
    const allowValidation = s.settings.allowValidation;
    const validation = allowValidation ? ensureSlotValidation(game, slot) : s.validationBySlot?.[key];
    writeCell(board, validation, row, col, value, s.solution, allowValidation);
    updateProgressForSlot(game, slot);

    return finishIfSolved(game, board, () => {
        s.finishedAtBySlot ??= {};
        s.finishedAtBySlot[key] = now;
        updateProgressForSlot(game, slot);
        s.winnerSlotIndex = slot;
        assignRanks(game);
    });
}
