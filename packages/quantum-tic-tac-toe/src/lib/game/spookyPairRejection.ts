import { applySpookyMove, IllegalSpookyMoveError } from '#lib/game/logic/index.js';
import { slotToMark } from '#lib/game/logic/cellState.js';
import type { QuantumTTTState } from '#lib/game/types.js';

/** Player-facing reason a spooky pair is not allowed, or null if the pair is legal. */
export function spookyPairRejectionReason(state: QuantumTTTState, a: number, b: number): string | null {
    const pair = `squares ${a + 1} and ${b + 1}`;
    const mark = slotToMark(state.currentPlayer);
    const sharedMoveId = state.cells[a].spooky.find(
        s => s.player === mark && state.cells[b].spooky.some(t => t.moveId === s.moveId)
    )?.moveId;
    if (sharedMoveId !== undefined) {
        return `You already linked ${pair} (move ${sharedMoveId}). Pick a different second square.`;
    }
    try {
        applySpookyMove(state, a, b, { skipStalemateWhenNoLegalSpooky: true });
        return null;
    } catch (e) {
        if (e instanceof IllegalSpookyMoveError) {
            return `Linking ${pair} would close a loop that can't collapse with the locked marks. Pick a different second square.`;
        }
        return `You can't link ${pair} right now. Pick a different second square.`;
    }
}
