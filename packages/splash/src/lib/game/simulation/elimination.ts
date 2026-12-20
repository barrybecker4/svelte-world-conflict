import type { SplashState } from '#lib/game/entities/gameTypes.js';
import { clearHostSim } from '#lib/game/simulation/simHost.js';

function clearAllPaintIndicators(state: SplashState): void {
    for (const seat of state.seats) {
        if (!seat.paintIndicator) {
            seat.paintIndicator = { cell: 0, mode: seat.paintMode, active: false };
        } else {
            seat.paintIndicator.active = false;
        }
    }
}

/** True when the seat is still in the match (missing `active` treated as true for old records). */
export function isSeatActive(state: SplashState, slotIndex: number): boolean {
    const seat = state.seats.find(s => s.slotIndex === slotIndex);
    return !!seat && seat.active !== false;
}

/** Active players still competing (not resigned / idle-dropped). */
export function activePlayers(state: SplashState): SplashState['players'] {
    return state.players.filter(p => isSeatActive(state, p.slotIndex));
}

/** End the match when fewer than two seats remain, or when no humans remain. */
export function checkMatchEndByElimination(state: SplashState): void {
    if (state.phase === 'finished') return;

    const active = activePlayers(state);
    const activeHumans = active.filter(p => !p.isAI);

    // Do not leave the arena running on AI alone once every human has left.
    if (activeHumans.length === 0) {
        state.phase = 'finished';
        state.winnerSlotIndices = [];
        clearAllPaintIndicators(state);
        clearHostSim(state);
        return;
    }

    if (active.length < 2) {
        state.phase = 'finished';
        state.winnerSlotIndices = active.map(p => p.slotIndex);
        clearAllPaintIndicators(state);
        clearHostSim(state);
    }
}
