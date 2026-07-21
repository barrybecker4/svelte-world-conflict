import type { GameRecord } from '../types';
import {
    cellValidationState,
    emptyValidationGrid,
    type CellValidationState
} from '../validation';
import { slotKey } from '../grid/keys';

export function writeCell(
    board: number[][],
    validation: CellValidationState[][] | undefined,
    row: number,
    col: number,
    value: number,
    solution: number[][] | undefined,
    allowValidation: boolean
): void {
    board[row]![col] = value;
    if (!validation) return;

    if (allowValidation && solution) {
        validation[row]![col] = cellValidationState(value, solution[row]?.[col]);
    } else {
        validation[row]![col] = 'empty';
    }
}

export function ensureSharedValidation(game: GameRecord): CellValidationState[][] {
    const s = game.sudoku;
    const len = s.settings.gridSize;
    if (!s.sharedValidation) {
        s.sharedValidation = emptyValidationGrid(len);
    }
    return s.sharedValidation;
}

export function ensureSlotValidation(game: GameRecord, slot: number): CellValidationState[][] {
    const s = game.sudoku;
    const key = slotKey(slot);
    const len = s.settings.gridSize;
    s.validationBySlot ??= {};
    if (!s.validationBySlot[key]) {
        s.validationBySlot[key] = emptyValidationGrid(len);
    }
    return s.validationBySlot[key]!;
}
