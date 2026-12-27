import type { ContentRating, GameDuration, Reply } from './types';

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

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 12;
export const DEFAULT_MAX_PLAYERS = 4;

export const STALE_GAME_TIMEOUT_MS = 30 * 60 * 1000;

export const ASK_MS = 60_000;
export const ANSWER_MS = 60_000;
/** Unused automatic reveal length; Continue holds use the player time limit. */
export const REVEAL_MS = 0;
export const CHALLENGE_WINDOW_MS = 20_000;
export const CHALLENGE_PLEA_MS = 45_000;
export const DEFENSE_MS = 45_000;
export const REBUTTAL_MS = 20_000;
export const VOTE_MS = 20_000;
/** Legacy judge beat — kept at 0; judge mode resolves synchronously after rebuttal. */
export const JUDGE_MS = 0;
export const GIVE_CARD_MS = 30_000;

export const DEFAULT_TIMERS_ENABLED = false;
export const TIME_LIMIT_MINUTES = [1, 2, 3] as const;
export type TimeLimitMinutes = (typeof TIME_LIMIT_MINUTES)[number];
export const DEFAULT_TIME_LIMIT_MINUTES: TimeLimitMinutes = 1;
export const DEFAULT_TIME_LIMIT_MS = DEFAULT_TIME_LIMIT_MINUTES * 60_000;

export function timeLimitMsFromMinutes(minutes: number): number {
    const clamped = TIME_LIMIT_MINUTES.includes(minutes as TimeLimitMinutes)
        ? (minutes as TimeLimitMinutes)
        : DEFAULT_TIME_LIMIT_MINUTES;
    return clamped * 60_000;
}

export const RATING_ORDER: ContentRating[] = ['everyone', 'teen', 'mature', 'risque'];

export const DEFAULT_RATING_FILTER: ContentRating[] = ['everyone', 'teen', 'mature'];

export const ALL_TAGS = [
    'honesty',
    'family',
    'work',
    'money',
    'relationships',
    'sexual',
    'civic',
    'politics',
    'cultural',
    'religious',
    'immigration',
    'friendship',
    'privacy',
    'digital',
    'ai',
    'health',
    'medical',
    'mental-health',
    'end-of-life'
] as const;

export function tagLabel(tag: string): string {
    if (tag === 'ai') return 'AI';
    return tag.replaceAll('-', ' ');
}

export const REPLIES: Reply[] = ['YES', 'NO', 'DEPENDS'];

export const NO_ANSWER_REASON = 'No answer given';

export const GAME_DURATIONS = ['short', 'normal', 'long'] as const satisfies readonly GameDuration[];
export const DEFAULT_GAME_DURATION: GameDuration = 'normal';

export type { GameDuration };

export function isGameDuration(value: unknown): value is GameDuration {
    return typeof value === 'string' && (GAME_DURATIONS as readonly string[]).includes(value);
}

export function gameDurationLabel(duration: GameDuration): string {
    if (duration === 'short') return 'Short';
    if (duration === 'long') return 'Long';
    return 'Normal';
}

/** Cards each player receives at deal, by player count and Duration. */
export function handSizeFor(playerCount: number, duration: GameDuration = DEFAULT_GAME_DURATION): number {
    const short = playerCount <= 5 ? 3 : playerCount <= 9 ? 2 : 1;
    const resolved = isGameDuration(duration) ? duration : DEFAULT_GAME_DURATION;
    return short + GAME_DURATIONS.indexOf(resolved);
}

/** @deprecated Prefer `handSizeFor(n, duration)`. Defaults to Normal. */
export function handSizeForPlayerCount(n: number): number {
    return handSizeFor(n, DEFAULT_GAME_DURATION);
}

export function ratingAllowed(rating: ContentRating, cap: ContentRating): boolean {
    return RATING_ORDER.indexOf(rating) <= RATING_ORDER.indexOf(cap);
}

export function isContentRating(value: unknown): value is ContentRating {
    return typeof value === 'string' && (RATING_ORDER as readonly string[]).includes(value);
}

export function normalizeRatingFilter(values: unknown): ContentRating[] {
    if (!Array.isArray(values)) return [];
    const selected = new Set(values.filter(isContentRating));
    return RATING_ORDER.filter(rating => selected.has(rating));
}

export function ratingsFromCap(cap: ContentRating): ContentRating[] {
    return RATING_ORDER.filter(rating => ratingAllowed(rating, cap));
}

export function resolveRatingFilter(source: { ratingFilter?: unknown; ratingCap?: unknown }): ContentRating[] {
    const fromFilter = normalizeRatingFilter(source.ratingFilter);
    if (fromFilter.length > 0) return fromFilter;
    if (isContentRating(source.ratingCap)) return ratingsFromCap(source.ratingCap);
    return [...DEFAULT_RATING_FILTER];
}

export function ratingLabel(rating: ContentRating): string {
    if (rating === 'everyone') return 'Everyone';
    if (rating === 'teen') return 'Teen';
    if (rating === 'mature') return 'Mature';
    return 'Risqué';
}

export function formatRatingFilter(ratings: ContentRating[]): string {
    return normalizeRatingFilter(ratings).map(ratingLabel).join(', ');
}
