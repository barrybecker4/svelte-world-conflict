import type { GameRecord } from '#lib/game/types.js';

/** Whole seconds left until `deadline` (never negative). */
export function secondsLeft(deadline: number, now: number): number {
    return Math.max(0, Math.ceil((deadline - now) / 1000));
}

/** True when `next` is an older snapshot of the game already shown (out-of-order response). */
export function isStaleUpdate(
    current: Pick<GameRecord, 'gameId' | 'lastUpdateAt'> | null,
    next: Pick<GameRecord, 'gameId' | 'lastUpdateAt'>
): boolean {
    if (!current || current.gameId !== next.gameId) return false;
    return next.lastUpdateAt < current.lastUpdateAt;
}
