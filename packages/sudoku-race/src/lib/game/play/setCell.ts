import type { GameRecord } from '../types';
import { validateSetCellInput } from './setCellInput';
import { applyCollaborativeSetCell } from './collaborativeSetCell';
import { applyCompetitiveSetCell } from './competitiveSetCell';
import type { SetCellResult } from './setCellResult';

export type { SetCellResult } from './setCellResult';

export function applySetCell(
    game: GameRecord,
    slot: number,
    row: number,
    col: number,
    value: number,
    now: number
): SetCellResult {
    const inputError = validateSetCellInput(game, row, col, value);
    if (inputError) return inputError;

    if (game.sudoku.settings.playMode === 'collaborative') {
        return applyCollaborativeSetCell(game, slot, row, col, value, now);
    }
    return applyCompetitiveSetCell(game, slot, row, col, value, now);
}
