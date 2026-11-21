import type { Player, WarfrontState } from '#lib/game/entities/gameTypes.js';

/** One-pass army sizes keyed by slot index. */
export function armySizeBySlot(state: WarfrontState): Map<number, number> {
    const sizes = new Map<number, number>();
    for (const id in state.units) {
        const owner = state.units[id]!.owner;
        sizes.set(owner, (sizes.get(owner) ?? 0) + 1);
    }
    return sizes;
}

/**
 * Stable sidebar order: (teams mode) by team, then by slot. Live stats such as kills or elimination
 * must not move rows mid-match; the results screen does the ranking.
 */
export function compareLeaderboardPlayers(a: Player, b: Player, groupByTeam = false): number {
    if (groupByTeam && a.teamId !== b.teamId) return a.teamId - b.teamId;
    return a.slotIndex - b.slotIndex;
}

export function sortedLeaderboardPlayers(state: WarfrontState): Player[] {
    const groupByTeam = state.gameplaySettings.matchMode === 'teams';
    return [...state.players].sort((a, b) => compareLeaderboardPlayers(a, b, groupByTeam));
}
