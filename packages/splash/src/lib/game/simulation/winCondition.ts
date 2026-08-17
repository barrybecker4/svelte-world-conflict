import type { SplashState } from '$lib/game/entities/gameTypes';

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
