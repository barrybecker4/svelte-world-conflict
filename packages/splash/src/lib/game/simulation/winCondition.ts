import type { SplashState } from '#lib/game/entities/gameTypes.js';

/** Sort by stealVolume desc, then ownDrained asc (less own drained wins). */
export function sortPlayersByScore(state: SplashState): SplashState['players'] {
    return [...state.players].sort((a, b) => {
        if (b.stealVolume !== a.stealVolume) return b.stealVolume - a.stealVolume;
        return a.ownDrained - b.ownDrained;
    });
}

export function resolveWinners(state: SplashState): number[] {
    if (state.players.length === 0) return [];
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
    const remaining = state.players.filter(p => p.slotIndex !== resignSlotIndex);
    if (remaining.length === 0) return [];
    return resolveWinners({ ...state, players: remaining });
}
