import type { GameStateData } from '#lib/game/entities/gameTypes.js';

/**
 * Animation frames are cloned from pre- or post-move states, so their turn stats
 * (moves, faith) can lag or lead the committed state. Within the same turn, keep the
 * committed stats so the HUD changes once per move instead of flickering per frame.
 */
export function withCommittedTurnStats(frame: GameStateData, committed: GameStateData | null): GameStateData {
    if (
        !committed ||
        committed.turnNumber !== frame.turnNumber ||
        committed.currentPlayerSlot !== frame.currentPlayerSlot
    ) {
        return frame;
    }
    return {
        ...frame,
        movesRemaining: committed.movesRemaining,
        faithByPlayer: committed.faithByPlayer
    };
}
