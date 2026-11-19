import type { GameRecord, QuantumTTTState } from '#lib/game/types.js';
import type { MutateApplyResult } from 'multiplayer-framework/shared';

/** In-memory resign apply for OCC mutate (no I/O). */
export function applyResignMutation(
    game: GameRecord,
    playerSlotIndex: 0 | 1,
    now: number
): MutateApplyResult {
    if (game.status !== 'ACTIVE') {
        return { ok: false, status: 400, error: 'Game is not in progress' };
    }

    const winner = (playerSlotIndex === 0 ? 1 : 0) as 0 | 1;
    const newState: QuantumTTTState = {
        gameId: game.quantumState.gameId,
        cells: game.quantumState.cells,
        nextMoveId: game.quantumState.nextMoveId,
        currentPlayer: game.quantumState.currentPlayer,
        phase: 'completed',
        winner,
        outcomeDetail: null
    };

    game.quantumState = newState;
    game.currentPlayerSlot = newState.currentPlayer;
    game.lastMoveAt = now;
    game.lastUpdateAt = now;
    game.status = 'COMPLETED';
    game.endReason = 'RESIGNATION';
    return { ok: true };
}
