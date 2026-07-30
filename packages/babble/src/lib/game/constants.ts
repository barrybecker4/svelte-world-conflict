export const BOARD_SIZE = 15;
export const CENTER = 7;
export const RACK_SIZE = 7;
export const BINGO_BONUS = 50;

export const MIN_PLAYERS = 1;
export const MAX_PLAYERS = 6;
export const DEFAULT_MAX_PLAYERS = 2;

export const PLAYER_COLORS = ['#22d3ee', '#f472b6', '#a3e635', '#fbbf24', '#c084fc', '#fb7185'];

export type PlayMode = 'turn' | 'async';

export const DEFAULT_PLAY_MODE: PlayMode = 'turn';

/** null = unlimited */
export const DEFAULT_TURN_SECONDS: number | null = null;
export const MIN_TURN_SECONDS = 60;
export const MAX_TURN_SECONDS = 600;

/** Beep each second when turn timer is at or below this many seconds. */
export const COUNTDOWN_WARNING_SECONDS = 10;

export const TURN_BANNER_MS = 2000;

export const DEFAULT_HINTS_ENABLED = false;

/** Glyph for an unassigned blank on board or rack. */
export const BLANK_GLYPH = '□';

export const STALE_GAME_TIMEOUT_MS = 30 * 60 * 1000;

/** Classic English Scrabble letter counts. */
export const LETTER_COUNTS: Record<string, number> = {
    A: 9,
    B: 2,
    C: 2,
    D: 4,
    E: 12,
    F: 2,
    G: 3,
    H: 2,
    I: 9,
    J: 1,
    K: 1,
    L: 4,
    M: 2,
    N: 6,
    O: 8,
    P: 2,
    Q: 1,
    R: 6,
    S: 4,
    T: 6,
    U: 4,
    V: 2,
    W: 2,
    X: 1,
    Y: 2,
    Z: 1,
    ' ': 2
};

/** Classic English Scrabble letter values (blank = 0). */
export const LETTER_VALUES: Record<string, number> = {
    A: 1,
    B: 3,
    C: 3,
    D: 2,
    E: 1,
    F: 4,
    G: 2,
    H: 4,
    I: 1,
    J: 8,
    K: 5,
    L: 1,
    M: 3,
    N: 1,
    O: 1,
    P: 3,
    Q: 10,
    R: 1,
    S: 1,
    T: 1,
    U: 1,
    V: 4,
    W: 4,
    X: 8,
    Y: 4,
    Z: 10,
    ' ': 0
};

export type Premium = 'DL' | 'TL' | 'DW' | 'TW' | null;

/** Standard Scrabble premium layout (row, col) for half-board; mirrored. */
const PREMIUM_HALF: Array<{ r: number; c: number; p: Premium }> = [
    // Triple word
    { r: 0, c: 0, p: 'TW' },
    { r: 0, c: 7, p: 'TW' },
    // Double word
    { r: 1, c: 1, p: 'DW' },
    { r: 2, c: 2, p: 'DW' },
    { r: 3, c: 3, p: 'DW' },
    { r: 4, c: 4, p: 'DW' },
    { r: 7, c: 7, p: 'DW' }, // center
    // Triple letter
    { r: 1, c: 5, p: 'TL' },
    { r: 5, c: 1, p: 'TL' },
    { r: 5, c: 5, p: 'TL' },
    // Double letter
    { r: 0, c: 3, p: 'DL' },
    { r: 2, c: 6, p: 'DL' },
    { r: 3, c: 0, p: 'DL' },
    { r: 6, c: 2, p: 'DL' },
    { r: 6, c: 6, p: 'DL' },
    { r: 7, c: 3, p: 'DL' }
];

function mirrorPremiums(): Premium[][] {
    const grid: Premium[][] = Array.from({ length: BOARD_SIZE }, () =>
        Array.from({ length: BOARD_SIZE }, () => null)
    );
    for (const { r, c, p } of PREMIUM_HALF) {
        const positions = [
            [r, c],
            [r, BOARD_SIZE - 1 - c],
            [BOARD_SIZE - 1 - r, c],
            [BOARD_SIZE - 1 - r, BOARD_SIZE - 1 - c],
            [c, r],
            [c, BOARD_SIZE - 1 - r],
            [BOARD_SIZE - 1 - c, r],
            [BOARD_SIZE - 1 - c, BOARD_SIZE - 1 - r]
        ];
        for (const [rr, cc] of positions) {
            grid[rr][cc] = p;
        }
    }
    return grid;
}

export const PREMIUM_GRID: Premium[][] = mirrorPremiums();

export function letterValue(letter: string, isBlank: boolean): number {
    if (isBlank) return 0;
    return LETTER_VALUES[letter.toUpperCase()] ?? 0;
}
