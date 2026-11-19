import { applyMove, legalCastleMoves } from '#lib/game/logic/index.js';
import { legalMovesForPlayer } from '#lib/game/logic/moves.js';
import type { NormalMove, CastleMove } from '#lib/game/logic/index.js';
import type { GameRecord } from '#lib/game/types.js';
import type { MutateApplyResult } from 'multiplayer-framework/shared';

export type MoveRequestBody = {
    playerSlotIndex?: number;
    from?: [number, number];
    to?: [number, number];
    castle?: { side: 'kingside' | 'queenside' };
};

/** In-memory board-move apply for OCC mutate (no I/O). */
export function applyBoardMoveMutation(
    game: GameRecord,
    body: MoveRequestBody,
    now: number
): MutateApplyResult {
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

    let move: NormalMove | CastleMove;

    if (body.castle) {
        const castleMoves = legalCastleMoves(state);
        const found = castleMoves.find(m => m.side === body.castle!.side);
        if (!found) {
            return { ok: false, status: 400, error: 'That castling move is not legal' };
        }
        move = found;
    } else {
        if (!body.from || !body.to) {
            return { ok: false, status: 400, error: 'Provide from and to coordinates' };
        }
        const [fr, fc] = body.from;
        const [tr, tc] = body.to;
        const legalMoves = legalMovesForPlayer(state);
        const found = legalMoves.find(
            m =>
                m.type === 'move' &&
                m.from[0] === fr &&
                m.from[1] === fc &&
                m.to[0] === tr &&
                m.to[1] === tc
        );
        if (!found) {
            return { ok: false, status: 400, error: 'That move is not legal' };
        }
        move = found as NormalMove;
    }

    const newState = applyMove(state, move);
    game.gameState = newState;
    game.currentPlayerSlot = newState.currentPlayer;
    game.lastMoveAt = now;
    game.lastUpdateAt = now;
    if (newState.phase === 'completed') {
        game.status = 'COMPLETED';
    }
    return { ok: true };
}
