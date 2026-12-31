import { DEFAULT_TURN_SECONDS } from '#lib/game/constants.js';
import type { BarricadeState, GameRecord } from '#lib/game/types.js';

/**
 * Local turn deadline after an optimistic barricade update.
 * - `null`: clear the timer (win / AI seat)
 * - `undefined`: leave the existing deadline alone (same seat still on clock)
 * - number: arm a fresh deadline for the next human seat
 */
export function optimisticTurnEndsAt(
    prev: BarricadeState | null | undefined,
    next: BarricadeState,
    game: Pick<GameRecord, 'turnSeconds' | 'players'>,
    now: number
): number | null | undefined {
    if (next.winner !== null || next.phase === 'done') return null;
    if (!prev || prev.currentPlayer === next.currentPlayer) return undefined;

    const player = game.players.find(p => p.slotIndex === next.currentPlayer);
    if (!player || player.isAI) return null;

    const secs = game.turnSeconds ?? DEFAULT_TURN_SECONDS;
    return now + secs * 1000;
}
