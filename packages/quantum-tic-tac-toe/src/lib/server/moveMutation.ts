import { applySpookyMove, IllegalSpookyMoveError } from '#lib/game/logic/index.js';
import type { GameRecord } from '#lib/game/types.js';
import type { MutateApplyResult } from 'multiplayer-framework/shared';

/** In-memory spooky-move apply for OCC mutate (no I/O). */
export function applySpookyMoveMutation(
    game: GameRecord,
    a: number,
    b: number,
    playerSlotIndex: number,
    now: number
): MutateApplyResult {
    if (game.status !== 'ACTIVE') {
        return { ok: false, status: 400, error: 'Game is not in progress' };
    }
    if (game.quantumState.phase !== 'playing') {
        return {
            ok: false,
            status: 400,
            error: 'Finish the loop resolution before placing new links'
        };
    }
    if (game.quantumState.currentPlayer !== playerSlotIndex) {
        return { ok: false, status: 400, error: 'Not your turn' };
    }

    try {
        const newState = applySpookyMove(game.quantumState, a, b);
        game.quantumState = newState;
        game.currentPlayerSlot = newState.currentPlayer;
        game.lastMoveAt = now;
        game.lastUpdateAt = now;
        if (newState.winner !== null) {
            game.status = 'COMPLETED';
        }
        return { ok: true };
    } catch (error) {
        if (error instanceof IllegalSpookyMoveError) {
            return { ok: false, status: 400, error: error.message };
        }
        throw error;
    }
}
