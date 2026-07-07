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
import { validateBoard, type CellValidationState } from './validation';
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

function writeCell(
    board: number[][],
    validation: CellValidationState[][] | undefined,
    row: number,
    col: number,
    value: number
): void {
    board[row]![col] = value;
    if (validation) {
        validation[row]![col] = 'empty';
    }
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

    writeCell(s.sharedBoard, s.sharedValidation, row, col, value);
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
    writeCell(board, s.validationBySlot?.[key], row, col, value);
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

export function applyValidate(game: GameRecord, slot: number): { ok: boolean; reason?: string } {
    if (!isPlayingPhase(game)) {
        return { ok: false, reason: 'Game is not in playing phase' };
    }

    const s = game.sudoku;
    if (!s.settings.allowValidation) {
        return { ok: false, reason: 'Validation is disabled for this game' };
    }
    if (!s.solution) {
        return { ok: false, reason: 'Solution not available' };
    }

    if (s.settings.playMode === 'collaborative') {
        if (!s.sharedBoard) return { ok: false, reason: 'Board not initialized' };
        s.sharedValidation = validateBoard(s.sharedBoard, s.givens, s.solution);
        return { ok: true };
    }

    const board = getBoardForSlot(game, slot);
    if (!board) return { ok: false, reason: 'Board not initialized' };
    s.validationBySlot ??= {};
    s.validationBySlot[slotKey(slot)] = validateBoard(board, s.givens, s.solution);
    return { ok: true };
}

export function advanceSudokuPhases(_game: GameRecord, _now: number): boolean {
    return false;
}

export { refreshAllProgress };
