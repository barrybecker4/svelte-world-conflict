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
/** Minimum human seats in the new-game config (solo = 1). The match begins when all configured seats are filled. */
export const MIN_PLAYERS = 1;
export const DEFAULT_MAX_PLAYERS = 6;
export const DEFAULT_TOTAL_ROUNDS = 5;
export const MIN_TOTAL_ROUNDS = 1;
export const MAX_TOTAL_ROUNDS = 15;

/** Pending (lobby) games older than this are removed from the open list and storage, like other games in the monorepo. */
export const STALE_GAME_TIMEOUT_MS = 30 * 60 * 1000;

export const ANSWERING_MS = 60_000;
/** No hard end to the answering phase while 2+ humans still owe an estimate (solo timer arms at 1 remaining). */
export const ANSWERING_OPEN_ENDED_MS = 100 * 365 * 24 * 60 * 60 * 1000;
export const DISCUSSION_MS = 20_000;
export const REVEAL_DWELL_MS = 20_000;
/** No pause between rounds; the next question appears as soon as the reveal phase ends. */
export const BETWEEN_ROUNDS_MS = 0;

/** How long a finished game stays in the Shared store; must outlast KV propagation to other edges. */
export const COMPLETED_RETENTION_MS = 5 * 60_000;
