import { applyMove } from '#lib/game/logic.js';
import type { GameRecord } from '#lib/game/types.js';
import type { MutateApplyResult } from 'multiplayer-framework/shared';

/** In-memory place apply for OCC mutate (no I/O). */
export function applyPlaceMutation(
    game: GameRecord,
    cell: number,
    playerSlotIndex: number,
    now: number
): MutateApplyResult {
    if (game.status !== 'ACTIVE') {
        return { ok: false, status: 400, error: 'Game is not in progress' };
    }
    if (game.tttState.currentPlayer !== playerSlotIndex) {
        return { ok: false, status: 400, error: 'Not your turn' };
    }
    if (game.tttState.board[cell] !== '') {
        return { ok: false, status: 400, error: 'Cell already taken' };
    }

    const newState = applyMove(game.tttState, cell);
    game.tttState = newState;
    game.currentPlayerSlot = newState.currentPlayer;
    game.lastMoveAt = now;
    game.lastUpdateAt = now;
    if (newState.winner !== null) {
        game.status = 'COMPLETED';
    }
    return { ok: true };
}
