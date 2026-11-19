import { applyDrop } from '#lib/game/logic/gameState.js';
import { legalDropSquares } from '#lib/game/logic/drops.js';
import type { GameRecord, PieceType } from '#lib/game/types.js';
import type { MutateApplyResult } from 'multiplayer-framework/shared';

export type DropRequestBody = {
    playerSlotIndex?: number;
    pieceType?: PieceType;
    to?: [number, number];
};

/** In-memory drop apply for OCC mutate (no I/O). */
export function applyDropMutation(
    game: GameRecord,
    body: DropRequestBody,
    now: number
): MutateApplyResult {
    if (!body.pieceType || !body.to) {
        return { ok: false, status: 400, error: 'Provide pieceType and to coordinates' };
    }
    if (game.status !== 'ACTIVE') {
        return { ok: false, status: 400, error: 'Game is not in progress' };
    }

    const state = game.gameState;
    if (state.phase !== 'playing') {
        return { ok: false, status: 400, error: 'Not in playing phase' };
    }
    if (state.currentPlayer !== body.playerSlotIndex) {
        return { ok: false, status: 400, error: 'Not your turn' };
    }

    const [tr, tc] = body.to;
    const legal = legalDropSquares(state, body.pieceType);
    const isLegal = legal.some(([r, c]) => r === tr && c === tc);
    if (!isLegal) {
        return { ok: false, status: 400, error: 'That drop is not legal' };
    }

    const newState = applyDrop(state, {
        type: 'drop',
        pieceType: body.pieceType,
        to: [tr, tc]
    });
    game.gameState = newState;
    game.currentPlayerSlot = newState.currentPlayer;
    game.lastMoveAt = now;
    game.lastUpdateAt = now;
    if (newState.phase === 'completed') {
        game.status = 'COMPLETED';
    }
    return { ok: true };
}
