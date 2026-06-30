export const PLAYER_COLORS = [
    '#a78bfa',
    '#34d399',
    '#fbbf24',
    '#f472b6',
    '#38bdf8',
    '#fb923c',
    '#f87171',
    '#2dd4bf',
    '#e879f9',
    '#fcd34d',
    '#60a5fa',
    '#c084fc'
];

export const MAX_PLAYERS = 12;
export const MIN_PLAYERS = 1;
export const DEFAULT_MAX_PLAYERS = 2;

export const MIN_ROUND_DURATION_MS = 60_000;
export const MAX_ROUND_DURATION_MS = 600_000;
export const DEFAULT_ROUND_DURATION_MS = 180_000;
export const DEFAULT_ROUND_DURATION_MINUTES = 2;
export const MIN_ROUND_DURATION_MINUTES = 1;
export const MAX_ROUND_DURATION_MINUTES = 10;

export const BOARD_SIZES = [4, 5, 6] as const;
export type BoardSize = (typeof BOARD_SIZES)[number];
export const DEFAULT_BOARD_SIZE: BoardSize = 4;

export function resolveBoardSize(size: unknown): BoardSize {
    return typeof size === 'number' && (BOARD_SIZES as readonly number[]).includes(size)
        ? (size as BoardSize)
        : DEFAULT_BOARD_SIZE;
}

export const STALE_GAME_TIMEOUT_MS = 30 * 60 * 1000;
export const RESULTS_DWELL_MS = 30_000;
export const COUNTDOWN_WARNING_SECONDS = 10;
export const MIN_WORD_LENGTH = 3;
