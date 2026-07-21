import type { GameRecord } from '../types';
import { isPlayingPhase } from '../lifecycle/playingPhase';
import { isGivenCell } from '../completion';
import { reject, type SetCellResult } from './setCellResult';

export function validateSetCellInput(
    game: GameRecord,
    row: number,
    col: number,
    value: number
): SetCellResult | null {
    if (!isPlayingPhase(game)) {
        return reject('Game is not in playing phase');
    }

    const s = game.sudoku;
    if (isGivenCell(s.givens, row, col)) {
        return reject('Cannot edit a given cell');
    }

    if (value !== 0 && (value < 1 || value > s.settings.gridSize)) {
        return reject('Invalid value');
    }

    const len = s.settings.gridSize;
    if (row < 0 || col < 0 || row >= len || col >= len) {
        return reject('Invalid cell');
    }

    return null;
}
