export const MIN_POSITIONS = 3;
export const MAX_POSITIONS = 7;
export const DEFAULT_POSITIONS = 4;

export const MIN_COLORS = 3;
export const MAX_COLORS = 7;
export const DEFAULT_COLORS = 4;

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 12;
export const DEFAULT_MAX_PLAYERS = 2;

export const MIN_MAX_GUESSES = 8;
export const MAX_MAX_GUESSES = 30;
export const DEFAULT_MAX_GUESSES = 12;

export const MIN_AUTO_SCORE_SECONDS = 5;
export const MAX_AUTO_SCORE_SECONDS = 30;
export const DEFAULT_AUTO_SCORE_SECONDS = 10;

export const MIN_AI_THINK_DELAY_SECONDS = 0;
export const MAX_AI_THINK_DELAY_SECONDS = 10;
export const DEFAULT_AI_THINK_DELAY_SECONDS = 2;

/** Up to 7 palette colors; a match uses the first `numColors`. */
export const PALETTE = [
    '#e11d48', // rose
    '#2563eb', // blue
    '#16a34a', // green
    '#ca8a04', // yellow
    '#9333ea', // purple
    '#ea580c', // orange
    '#0f766e' // teal
] as const;

/** Accessible names for PALETTE, index-aligned. */
export const PALETTE_NAMES = ['Red', 'Blue', 'Green', 'Gold', 'Purple', 'Orange', 'Teal'] as const;

export function colorName(color: number): string {
    return PALETTE_NAMES[color] ?? `Color ${color + 1}`;
}

export const PLAYER_COLORS = [
    '#ef4444',
    '#3b82f6',
    '#22c55e',
    '#eab308',
    '#a855f7',
    '#f97316',
    '#14b8a6',
    '#ec4899',
    '#6366f1',
    '#84cc16',
    '#06b6d4',
    '#f43f5e'
] as const;

export function clampInt(n: number, min: number, max: number): number {
    if (!Number.isFinite(n)) return min;
    return Math.min(max, Math.max(min, Math.round(n)));
}
