import type { GameRecord, SudokuGameState, SudokuSettings } from './types';
import {
    DEFAULT_ALLOW_PENCIL_MARKS,
    DEFAULT_ALLOW_VALIDATION,
    DEFAULT_DIFFICULTY,
    DEFAULT_GRID_SIZE,
    DEFAULT_PLAY_MODE
} from './constants';

export function createInitialSudokuState(settings?: Partial<SudokuSettings>): SudokuGameState {
    return {
        settings: {
            playMode: settings?.playMode ?? DEFAULT_PLAY_MODE,
            difficulty: settings?.difficulty ?? DEFAULT_DIFFICULTY,
            gridSize: settings?.gridSize ?? DEFAULT_GRID_SIZE,
            allowValidation: settings?.allowValidation ?? DEFAULT_ALLOW_VALIDATION,
            allowPencilMarks: settings?.allowPencilMarks ?? DEFAULT_ALLOW_PENCIL_MARKS
        },
        phase: 'PLAYING',
        startedAt: 0,
        puzzleSeed: 0,
        givens: []
    };
}
