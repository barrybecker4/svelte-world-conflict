export type PlayMode = 'competitive' | 'collaborative';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type GridSize = 4 | 9 | 16;
export type SudokuPhase = 'PLAYING' | 'RESULTS';
/** 0 = unlimited incorrect guesses. */
export type MistakeLimit = 0 | 5 | 10 | 20;

export const MIN_PLAYERS = 1;
export const MAX_PLAYERS = 6;
export const DEFAULT_MAX_PLAYERS = 2;

export const GRID_SIZES: GridSize[] = [4, 9, 16];
export const DEFAULT_GRID_SIZE: GridSize = 9;

export const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];
export const DEFAULT_DIFFICULTY: Difficulty = 'medium';

export const DEFAULT_PLAY_MODE: PlayMode = 'competitive';
export const DEFAULT_ALLOW_VALIDATION = true;
/** Tied to allowValidation: explanations are always on when auto-validate is on. */
export const DEFAULT_SHOW_VALIDATION_REASONS = true;
export const DEFAULT_ALLOW_PENCIL_MARKS = true;
export const DEFAULT_ALLOW_CELL_NOTES = false;

export const MISTAKE_LIMITS: MistakeLimit[] = [5, 10, 20, 0];
export const DEFAULT_MISTAKE_LIMIT: MistakeLimit = 5;

export const STALE_GAME_TIMEOUT_MS = 30 * 60 * 1000;

/** Soft player hues — keep clear of dark saturated validation green/red. */
export const PLAYER_COLORS = ['#60a5fa', '#a78bfa', '#fb923c', '#67e8f9', '#fbbf24', '#f472b6'];

export interface ClueCountRange {
    min: number;
    max: number;
}

export const CLUE_COUNT_RANGES: Record<GridSize, Record<Difficulty, ClueCountRange>> = {
    4: {
        easy: { min: 12, max: 14 },
        medium: { min: 8, max: 11 },
        hard: { min: 4, max: 7 }
    },
    9: {
        easy: { min: 40, max: 45 },
        medium: { min: 32, max: 39 },
        hard: { min: 24, max: 31 }
    },
    16: {
        easy: { min: 130, max: 145 },
        medium: { min: 110, max: 129 },
        hard: { min: 90, max: 109 }
    }
};

export function resolveGridSize(n: unknown): GridSize {
    if (typeof n === 'number' && (GRID_SIZES as readonly number[]).includes(n)) {
        return n as GridSize;
    }
    return DEFAULT_GRID_SIZE;
}

export function resolveDifficulty(n: unknown): Difficulty {
    if (n === 'easy' || n === 'hard') return n;
    return 'medium';
}

export function resolvePlayMode(n: unknown): PlayMode {
    if (n === 'collaborative') return 'collaborative';
    return 'competitive';
}

export function resolveBoolean(n: unknown, defaultValue: boolean): boolean {
    if (typeof n === 'boolean') return n;
    return defaultValue;
}

export function resolveMistakeLimit(n: unknown): MistakeLimit {
    if (typeof n === 'number' && (MISTAKE_LIMITS as readonly number[]).includes(n)) {
        return n as MistakeLimit;
    }
    return DEFAULT_MISTAKE_LIMIT;
}
