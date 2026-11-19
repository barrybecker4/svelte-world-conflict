import { applyCollapseChoice } from '#lib/game/logic/index.js';
import type { GameRecord } from '#lib/game/types.js';
import type { MutateApplyResult } from 'multiplayer-framework/shared';

/** In-memory collapse-choice apply for OCC mutate (no I/O). */
export function applyCollapseMutation(
    game: GameRecord,
    optionIndex: 0 | 1,
    playerSlotIndex: number,
    now: number
): MutateApplyResult {
    if (game.status !== 'ACTIVE') {
        return { ok: false, status: 400, error: 'Game is not in progress' };
    }
    if (game.quantumState.phase !== 'collapse_choice') {
        return { ok: false, status: 400, error: 'No loop resolution is pending' };
    }
    if (game.quantumState.chooserSlot !== playerSlotIndex) {
        return {
            ok: false,
            status: 400,
            error: 'Only the resolver may choose how the loop settles'
        };
    }

    const newState = applyCollapseChoice(game.quantumState, optionIndex);
    game.quantumState = newState;
    game.currentPlayerSlot = newState.currentPlayer;
    game.lastMoveAt = now;
    game.lastUpdateAt = now;
    if (newState.winner !== null) {
        game.status = 'COMPLETED';
    }
    return { ok: true };
}
