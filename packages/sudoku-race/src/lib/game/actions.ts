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
import { validateBoard } from './validation';

function slotKey(slot: number): string {
    return String(slot);
}

export { beginPlayingPhase, finishGame, isPlayingPhase, occupiedSlots };

export interface SetCellResult {
    ok: boolean;
    reason?: string;
    gameEnded?: boolean;
}

export function applySetCell(
    game: GameRecord,
    slot: number,
    row: number,
    col: number,
    value: number,
    now: number
): SetCellResult {
    if (!isPlayingPhase(game)) {
        return { ok: false, reason: 'Game is not in playing phase' };
    }

    const s = game.sudoku;
    if (isGivenCell(s.givens, row, col)) {
        return { ok: false, reason: 'Cannot edit a given cell' };
    }

    if (value !== 0 && (value < 1 || value > s.settings.gridSize)) {
        return { ok: false, reason: 'Invalid value' };
    }

    const len = s.settings.gridSize;
    if (row < 0 || col < 0 || row >= len || col >= len) {
        return { ok: false, reason: 'Invalid cell' };
    }

    if (s.settings.playMode === 'collaborative') {
        if (!s.sharedBoard) return { ok: false, reason: 'Board not initialized' };
        s.sharedBoard[row]![col] = value;
        if (s.sharedValidation) {
            s.sharedValidation[row]![col] = 'empty';
        }
        if (s.solution && isCompleteAndCorrect(s.sharedBoard, s.givens, s.solution)) {
            s.finishedAt = now;
            finishGame(game);
            return { ok: true, gameEnded: true };
        }
        return { ok: true };
    }

    const key = slotKey(slot);
    if (!s.boardsBySlot?.[key]) {
        return { ok: false, reason: 'Board not initialized' };
    }
    if (s.finishedAtBySlot?.[key]) {
        return { ok: false, reason: 'You have already finished' };
    }

    s.boardsBySlot[key]![row]![col] = value;
    if (s.validationBySlot?.[key]) {
        s.validationBySlot[key]![row]![col] = 'empty';
    }
    updateProgressForSlot(game, slot);

    if (s.solution && isCompleteAndCorrect(s.boardsBySlot[key]!, s.givens, s.solution)) {
        s.finishedAtBySlot ??= {};
        s.finishedAtBySlot[key] = now;
        updateProgressForSlot(game, slot);
        s.winnerSlotIndex = slot;
        assignRanks(game);
        finishGame(game);
        return { ok: true, gameEnded: true };
    }

    return { ok: true };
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
