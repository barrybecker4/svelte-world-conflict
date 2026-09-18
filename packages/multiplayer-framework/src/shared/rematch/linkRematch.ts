import type { MutateApplyResult } from '../storage/mutateGameRecord';
import { isSeatedPlayer } from './seats';
import {
    isRematchSourceReady,
    promoteFinishedToCompleted,
    type GetRematchPlayPhase
} from './sourceReady';
import type { RematchGameRecordLike } from './types';

export type LinkRematchData = { rematchGameId: string; created: boolean };

/**
 * OCC apply for linking a rematch sibling on a finished source game.
 * Idempotent: keeps an existing rematchGameId when already set.
 * Promotes ACTIVE+finished/RESULTS → COMPLETED before linking (finish race).
 */
export function linkRematchOnSource<TGame extends RematchGameRecordLike>(
    game: TGame,
    slotIndex: number,
    newGameId: string,
    now = Date.now(),
    getPlayPhase?: GetRematchPlayPhase<TGame>
): MutateApplyResult<LinkRematchData> {
    promoteFinishedToCompleted(game, now, getPlayPhase);

    if (!isRematchSourceReady(game, getPlayPhase) || game.status !== 'COMPLETED') {
        return { ok: false, status: 400, error: 'Game is not completed' };
    }
    if (!isSeatedPlayer(game, slotIndex)) {
        return { ok: false, status: 403, error: 'Invalid player slot' };
    }

    if (game.rematchGameId) {
        return {
            ok: true,
            data: { rematchGameId: game.rematchGameId, created: false }
        };
    }

    game.rematchGameId = newGameId;
    game.lastUpdateAt = now;
    return { ok: true, data: { rematchGameId: newGameId, created: true } };
}
