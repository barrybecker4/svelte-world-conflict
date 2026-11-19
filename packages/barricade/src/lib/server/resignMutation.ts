import type { GameRecord } from '#lib/game/types.js';
import type { MutateApplyResult } from 'multiplayer-framework/shared';

/** The resigning seat loses. The opponent wins and rematch stays available. */
export function applyResignMutation(
    game: GameRecord,
    playerSlotIndex: 0 | 1,
    now: number
): MutateApplyResult {
    if (game.status !== 'ACTIVE') {
        return { ok: false, status: 400, error: 'Game is not in progress' };
    }
    const winner = (playerSlotIndex === 0 ? 1 : 0) as 0 | 1;
    game.barricade = {
        ...game.barricade,
        winner,
        phase: 'done'
    };
    game.currentPlayerSlot = game.barricade.currentPlayer;
    game.lastMoveAt = now;
    game.lastUpdateAt = now;
    game.status = 'COMPLETED';
    game.turnEndsAt = null;
    return { ok: true };
}
