import {
    DEFAULT_ALLOW_CELL_NOTES,
    DEFAULT_ALLOW_PENCIL_MARKS,
    DEFAULT_ALLOW_VALIDATION,
    DEFAULT_DIFFICULTY,
    DEFAULT_GRID_SIZE,
    DEFAULT_MAX_PLAYERS,
    DEFAULT_MISTAKE_LIMIT,
    DEFAULT_PLAY_MODE,
    DEFAULT_SHOW_VALIDATION_REASONS,
    MAX_PLAYERS,
    MIN_PLAYERS,
    PLAYER_COLORS,
    resolveBoolean,
    resolveDifficulty,
    resolveGridSize,
    resolveMistakeLimit,
    resolvePlayMode,
    type Difficulty,
    type GridSize,
    type MistakeLimit,
    type PlayMode
} from './constants';

export function clampInt(n: number, lo: number, hi: number): number {
    return Math.min(hi, Math.max(lo, Math.trunc(n)));
}

export function clampMaxPlayers(n: number): number {
    return clampInt(n, MIN_PLAYERS, Math.min(MAX_PLAYERS, PLAYER_COLORS.length));
}

export interface ResolvedCreateGameOptions {
    maxPlayers: number;
    playMode: PlayMode;
    difficulty: Difficulty;
    gridSize: GridSize;
    allowValidation: boolean;
    showValidationReasons: boolean;
    allowPencilMarks: boolean;
    allowCellNotes: boolean;
    mistakeLimit: MistakeLimit;
}

export function resolveCreateGameOptions(body: {
    maxPlayers?: number;
    playMode?: string;
    difficulty?: string;
    gridSize?: number;
    allowValidation?: boolean;
    showValidationReasons?: boolean;
    allowPencilMarks?: boolean;
    allowCellNotes?: boolean;
    mistakeLimit?: number;
}): ResolvedCreateGameOptions {
    const allowValidation = resolveBoolean(body.allowValidation, DEFAULT_ALLOW_VALIDATION);
    return {
        maxPlayers: clampMaxPlayers(typeof body.maxPlayers === 'number' ? body.maxPlayers : DEFAULT_MAX_PLAYERS),
        playMode: resolvePlayMode(body.playMode ?? DEFAULT_PLAY_MODE),
        difficulty: resolveDifficulty(body.difficulty ?? DEFAULT_DIFFICULTY),
        gridSize: resolveGridSize(body.gridSize ?? DEFAULT_GRID_SIZE),
        allowValidation,
        showValidationReasons: allowValidation
            ? resolveBoolean(body.showValidationReasons, DEFAULT_SHOW_VALIDATION_REASONS)
            : false,
        allowPencilMarks: resolveBoolean(body.allowPencilMarks, DEFAULT_ALLOW_PENCIL_MARKS),
        allowCellNotes: resolveBoolean(body.allowCellNotes, DEFAULT_ALLOW_CELL_NOTES),
        mistakeLimit: resolveMistakeLimit(
            body.mistakeLimit !== undefined ? body.mistakeLimit : DEFAULT_MISTAKE_LIMIT
        )
    };
}
