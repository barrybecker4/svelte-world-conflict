import type { GameRecord } from './types';
import {
    assignRanks,
    beginPlayingPhase,
    finishGame,
    getBoardForSlot,
    isPlayingPhase,
    occupiedSlots,
    refreshAllProgress,
    updateProgressForSlot
} from './initialState';
import { isCompleteAndCorrect, isGivenCell } from './completion';
import { type CellValidationState } from './validation';
import { slotKey } from './units';

export { beginPlayingPhase, finishGame, isPlayingPhase, occupiedSlots };

export interface SetCellResult {
    ok: boolean;
    reason?: string;
    gameEnded?: boolean;
}

function reject(reason: string): SetCellResult {
    return { ok: false, reason };
}

function validateSetCellInput(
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

function emptyValidationGrid(len: number): CellValidationState[][] {
    return Array.from({ length: len }, () => Array.from({ length: len }, () => 'empty' as const));
}

function cellValidationState(
    value: number,
    solutionValue: number | undefined
): CellValidationState {
    if (value === 0) return 'empty';
    if (solutionValue !== undefined && value === solutionValue) return 'correct';
    return 'wrong';
}

function writeCell(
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

function ensureSharedValidation(game: GameRecord): CellValidationState[][] {
    const s = game.sudoku;
    const len = s.settings.gridSize;
    if (!s.sharedValidation) {
        s.sharedValidation = emptyValidationGrid(len);
    }
    return s.sharedValidation;
}

function ensureSlotValidation(game: GameRecord, slot: number): CellValidationState[][] {
    const s = game.sudoku;
    const key = slotKey(slot);
    const len = s.settings.gridSize;
    s.validationBySlot ??= {};
    if (!s.validationBySlot[key]) {
        s.validationBySlot[key] = emptyValidationGrid(len);
    }
    return s.validationBySlot[key]!;
}

function finishIfSolved(game: GameRecord, board: number[][], onFinish?: () => void): SetCellResult {
    const s = game.sudoku;
    if (!s.solution || !isCompleteAndCorrect(board, s.givens, s.solution)) {
        return { ok: true };
    }
    onFinish?.();
    finishGame(game);
    return { ok: true, gameEnded: true };
}

function applyCollaborativeSetCell(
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
    if (
        value !== current &&
        credited >= 0 &&
        credited !== slot &&
        solutionValue !== undefined &&
        current === solutionValue
    ) {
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

function applyCompetitiveSetCell(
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

export function advanceSudokuPhases(_game: GameRecord, _now: number): boolean {
    return false;
}

export { refreshAllProgress, getBoardForSlot };
