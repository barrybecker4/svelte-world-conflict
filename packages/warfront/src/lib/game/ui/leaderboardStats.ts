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

/** Alive commanders first, then (teams mode) by team, then by units killed descending. */
export function compareLeaderboardPlayers(a: Player, b: Player, groupByTeam = false): number {
    if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
    if (groupByTeam && a.teamId !== b.teamId) return a.teamId - b.teamId;
    return b.unitsKilled - a.unitsKilled;
}

export function sortedLeaderboardPlayers(state: WarfrontState): Player[] {
    const groupByTeam = state.gameplaySettings.matchMode === 'teams';
    return [...state.players].sort((a, b) => compareLeaderboardPlayers(a, b, groupByTeam));
}
