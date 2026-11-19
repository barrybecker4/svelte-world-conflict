import { applyPawnReplace } from '#lib/game/logic/gameState.js';
import { PROMOTABLE_PIECES } from '#lib/game/constants.js';
import type { GameRecord, PieceType } from '#lib/game/types.js';
import type { MutateApplyResult } from 'multiplayer-framework/shared';

export type PawnReplaceRequestBody = {
    playerSlotIndex?: number;
    pieceType?: PieceType;
};

/** In-memory pawn-replace apply for OCC mutate (no I/O). */
export function applyPawnReplaceMutation(
    game: GameRecord,
    body: PawnReplaceRequestBody,
    now: number
): MutateApplyResult {
    if (!body.pieceType || !(PROMOTABLE_PIECES as readonly string[]).includes(body.pieceType)) {
        return {
            ok: false,
            status: 400,
            error: `pieceType must be one of: ${PROMOTABLE_PIECES.join(', ')}`
        };
    }
    if (game.status !== 'ACTIVE') {
        return { ok: false, status: 400, error: 'Game is not in progress' };
    }

    const state = game.gameState;
    if (state.phase !== 'pawn_replace') {
        return { ok: false, status: 400, error: 'Not in pawn replacement phase' };
    }
    if (state.currentPlayer !== body.playerSlotIndex) {
        return { ok: false, status: 400, error: 'Not your turn' };
    }

    const newState = applyPawnReplace(state, body.pieceType);
    if (newState === state) {
        return { ok: false, status: 400, error: 'Invalid piece choice' };
    }

    game.gameState = newState;
    game.currentPlayerSlot = newState.currentPlayer;
    game.lastMoveAt = now;
    game.lastUpdateAt = now;
    if (newState.phase === 'completed') {
        game.status = 'COMPLETED';
    }
    return { ok: true };
}
