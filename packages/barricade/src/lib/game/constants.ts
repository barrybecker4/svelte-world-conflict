/** Seat 0 = green, seat 1 = orange (also used in app.css --player-*-color). */
export const PLAYER_COLORS = ['#4ade80', '#fb923c'] as const;

/** Display names for seats — must match PLAYER_COLORS and UI copy everywhere. */
export const PLAYER_COLOR_NAMES = ['Green', 'Orange'] as const;

export function seatColorName(slotIndex: number): string {
    return PLAYER_COLOR_NAMES[slotIndex === 0 ? 0 : 1];
}

/** Default seconds per full turn (pawn + wall). */
export const DEFAULT_TURN_SECONDS = 60;
export const MIN_TURN_SECONDS = 30;
export const MAX_TURN_SECONDS = 180;
export const TURN_SECONDS_STEP = 30;
/** Client warning styling when this many seconds or fewer remain. */
export const TIMER_WARNING_SECONDS = 10;
