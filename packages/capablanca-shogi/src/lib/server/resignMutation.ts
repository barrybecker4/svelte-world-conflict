import type { GameRecord, Player } from '#lib/game/types.js';
import type { MutateApplyResult } from 'multiplayer-framework/shared';

/** In-memory resign apply for OCC mutate (no I/O). */
export function applyResignMutation(
    game: GameRecord,
    playerSlotIndex: Player,
    now: number
): MutateApplyResult {
    if (game.status !== 'ACTIVE') {
        return { ok: false, status: 400, error: 'Game is not in progress' };
    }

    const state = game.gameState;
    if (state.phase !== 'playing') {
        return { ok: false, status: 400, error: 'Not in playing phase' };
    }

    const winner = (playerSlotIndex === 0 ? 1 : 0) as Player;
    game.gameState = {
        ...state,
        phase: 'completed',
        winner
    };
    game.lastMoveAt = now;
    game.lastUpdateAt = now;
    game.status = 'COMPLETED';
    return { ok: true };
}
