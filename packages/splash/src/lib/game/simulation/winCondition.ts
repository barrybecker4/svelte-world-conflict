import type { SplashState } from '#lib/game/entities/gameTypes.js';
import { activePlayers } from '#lib/game/simulation/elimination.js';

/** Sort by stealVolume desc, then ownDrained asc (less own drained wins). */
export function sortPlayersByScore(state: SplashState): SplashState['players'] {
    return [...activePlayers(state)].sort((a, b) => {
        if (b.stealVolume !== a.stealVolume) return b.stealVolume - a.stealVolume;
        return a.ownDrained - b.ownDrained;
    });
}

export function resolveWinners(state: SplashState): number[] {
    const competitors = activePlayers(state);
    if (competitors.length === 0) return [];
    const sorted = sortPlayersByScore(state);
    const best = sorted[0]!;
    return sorted
        .filter(
            p => p.stealVolume === best.stealVolume && p.ownDrained === best.ownDrained
        )
        .map(p => p.slotIndex);
}

/** Winners among players who did not resign. Empty if only the resigner remains. */
export function forfeitWinners(state: SplashState, resignSlotIndex: number): number[] {
    const remaining = activePlayers(state).filter(p => p.slotIndex !== resignSlotIndex);
    if (remaining.length === 0) return [];
    return resolveWinners({ ...state, players: remaining });
}
