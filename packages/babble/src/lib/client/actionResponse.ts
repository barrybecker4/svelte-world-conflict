import type { GameRecord } from '#lib/game/types.js';

/**
 * The game from a place/pass/exchange response, or null when it must not replace `current`:
 * missing, for another game, or behind a state that sync already delivered.
 */
export function gameFromActionResponse(
    current: GameRecord | null,
    next: GameRecord | undefined
): GameRecord | null {
    if (!current || !next || next.gameId !== current.gameId) return null;
    if (next.babble.moveHistory.length < current.babble.moveHistory.length) return null;
    return next;
}
