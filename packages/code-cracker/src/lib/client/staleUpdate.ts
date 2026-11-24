import type { GameRecord } from '#lib/game/types.js';

/** True when `next` is an older snapshot of the game already shown (out-of-order response). */
export function isStaleUpdate(
    current: Pick<GameRecord, 'gameId' | 'lastUpdateAt'> | null,
    next: Pick<GameRecord, 'gameId' | 'lastUpdateAt'>
): boolean {
    if (!current || current.gameId !== next.gameId) return false;
    return next.lastUpdateAt < current.lastUpdateAt;
}
