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
export const DEFAULT_SHOW_TRIADS = false;

export const INITIAL_VISIBLE_CARDS = 12;
export const MAX_VISIBLE_CARDS = 20;
export const CARDS_PER_REFILL = 3;

/** Ring buffer of recent claim events for client animation catch-up. */
export const RECENT_CLAIMS_CAP = 16;

export const STALE_GAME_TIMEOUT_MS = 30 * 60 * 1000;

export const HUE_COLORS = ['#27a645', '#e84393', '#1cb3d9'] as const;

/** Semi-transparent fill for the glass fill style (fill === 1). */
export const GLASS_FILL_OPACITY = 0.28;
