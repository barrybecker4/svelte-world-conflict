import type { SudokuGameState, SudokuSettings } from '../types';
import {
    DEFAULT_ALLOW_CELL_NOTES,
    DEFAULT_ALLOW_PENCIL_MARKS,
    DEFAULT_ALLOW_VALIDATION,
    DEFAULT_DIFFICULTY,
    DEFAULT_GRID_SIZE,
    DEFAULT_MISTAKE_LIMIT,
    DEFAULT_PLAY_MODE,
    DEFAULT_SHOW_VALIDATION_REASONS
} from '../constants';

export function createInitialSudokuState(settings?: Partial<SudokuSettings>): SudokuGameState {
    const allowValidation = settings?.allowValidation ?? DEFAULT_ALLOW_VALIDATION;
    return {
        settings: {
            playMode: settings?.playMode ?? DEFAULT_PLAY_MODE,
            difficulty: settings?.difficulty ?? DEFAULT_DIFFICULTY,
            gridSize: settings?.gridSize ?? DEFAULT_GRID_SIZE,
            allowValidation,
            showValidationReasons: allowValidation
                ? (settings?.showValidationReasons ?? DEFAULT_SHOW_VALIDATION_REASONS)
                : false,
            allowPencilMarks: settings?.allowPencilMarks ?? DEFAULT_ALLOW_PENCIL_MARKS,
            allowCellNotes: settings?.allowCellNotes ?? DEFAULT_ALLOW_CELL_NOTES,
            mistakeLimit: settings?.mistakeLimit ?? DEFAULT_MISTAKE_LIMIT
        },
        phase: 'PLAYING',
        startedAt: 0,
        puzzleSeed: 0,
        givens: []
    };
}
