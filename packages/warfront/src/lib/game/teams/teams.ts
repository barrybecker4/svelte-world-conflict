import type { MatchMode, Player, PlayerSlot, WarfrontState } from '#lib/game/entities/gameTypes.js';

/** Display labels for team ids 0–7 (Team A … Team H). */
const TEAM_LETTERS = 'ABCDEFGH';

export function teamIdOf(state: WarfrontState, slotIndex: number): number {
    const player = state.players.find(p => p.slotIndex === slotIndex);
    return player?.teamId ?? slotIndex;
}

export function areAllied(state: WarfrontState, slotA: number, slotB: number): boolean {
    if (slotA === slotB) return true;
    return teamIdOf(state, slotA) === teamIdOf(state, slotB);
}

export function isHostile(state: WarfrontState, slotA: number, slotB: number): boolean {
    return !areAllied(state, slotA, slotB);
}

export function teamLabel(teamId: number): string {
    const letter = TEAM_LETTERS[teamId] ?? String(teamId + 1);
    return `Team ${letter}`;
}

/** Alive players still in the match. */
export function alivePlayers(state: WarfrontState): Player[] {
    return state.players.filter(p => !p.eliminated);
}

/** Distinct team ids among alive players. */
export function aliveTeamIds(state: WarfrontState): number[] {
    const ids = new Set<number>();
    for (const p of alivePlayers(state)) ids.add(p.teamId);
    return [...ids].sort((a, b) => a - b);
}

export function playerOnWinningTeam(player: Player, winnerTeamId: number | undefined): boolean {
    return winnerTeamId !== undefined && player.teamId === winnerTeamId;
}

export function resolveMatchMode(mode: MatchMode | undefined): MatchMode {
    return mode ?? 'ffa';
}

/** Normalize slot team ids for lobby/create. FFA forces unique teams. */
export function resolveSlotTeamId(slot: PlayerSlot, matchMode: MatchMode | undefined): number {
    if (resolveMatchMode(matchMode) === 'ffa') return slot.slotIndex;
    return slot.teamId ?? 0;
}

/** Apply FFA (unique team per slot) or alternate slots between Team A and Team B. */
export function applyTeamPreset(slots: PlayerSlot[], preset: 'ffa' | 'alternate'): PlayerSlot[] {
    if (preset === 'ffa') {
        return slots.map(s => ({ ...s, teamId: s.slotIndex }));
    }

    const sorted = [...slots].sort((a, b) => a.slotIndex - b.slotIndex);
    const bySlot = new Map(sorted.map((s, i) => [s.slotIndex, i % 2]));
    return slots.map(s => ({ ...s, teamId: bySlot.get(s.slotIndex) ?? 0 }));
}

/** Team choices for an arena: one team per seat would just be free-for-all. */
export function maxTeamCount(seats: number): number {
    return Math.max(2, seats - 1);
}

/** Team a newly added teams-mode slot should join: the smallest of the teams in use (min. A and B). */
export function balancedTeamId(slots: PlayerSlot[], teamCount: number = 2): number {
    const counts = new Map<number, number>([
        [0, 0],
        [1, 0]
    ]);
    for (const slot of slots) {
        const id = slot.teamId ?? 0;
        if (id < teamCount) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    let best = 0;
    for (const [id, count] of [...counts].sort((a, b) => a[0] - b[0])) {
        if (count < counts.get(best)!) best = id;
    }
    return best;
}

/** Move slots whose team no longer exists (smaller arena) onto the smallest valid team. */
export function clampSlotTeams(slots: PlayerSlot[], teamCount: number): PlayerSlot[] {
    let next = slots;
    for (const slot of slots) {
        if ((slot.teamId ?? 0) < teamCount) continue;
        const others = next.filter(s => s.slotIndex !== slot.slotIndex);
        const teamId = balancedTeamId(others, teamCount);
        next = next.map(s => (s.slotIndex === slot.slotIndex ? { ...s, teamId } : s));
    }
    return next;
}

export function setSlotTeamId(slots: PlayerSlot[], slotIndex: number, teamId: number): PlayerSlot[] {
    return slots.map(s => (s.slotIndex === slotIndex ? { ...s, teamId } : s));
}

/** Teams mode needs at least two distinct teams among active slots. */
export function validateTeamSetup(slots: PlayerSlot[], matchMode: MatchMode | undefined): string | null {
    if (resolveMatchMode(matchMode) !== 'teams') return null;
    const active = slots.filter(s => s.type !== 'Disabled');
    const teams = new Set(active.map(s => s.teamId ?? 0));
    if (teams.size < 2) {
        return 'Teams mode needs at least two teams';
    }
    return null;
}

function distSq(ax: number, ay: number, bx: number, by: number): number {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
}

/**
 * Assign arena spawns to players. FFA keeps slot order; team games cluster teammates
 * and spread opposing teams.
 */
export function assignTeamSpawns(
    players: Player[],
    spawns: Array<{ x: number; y: number }>
): Array<{ x: number; y: number }> {
    if (players.length === 0) return [];
    if (spawns.length === 0) {
        return players.map(() => ({ x: 0, y: 0 }));
    }

    const uniqueTeams = new Set(players.map(p => p.teamId));
    if (uniqueTeams.size === players.length) {
        return players.map((_, i) => spawns[Math.min(i, spawns.length - 1)]!);
    }

    const order = players
        .map((_, i) => i)
        .sort((a, b) => {
            const t = players[a]!.teamId - players[b]!.teamId;
            if (t !== 0) return t;
            return players[a]!.slotIndex - players[b]!.slotIndex;
        });

    const used = new Set<number>();
    const assigned: Array<{ x: number; y: number } | null> = players.map(() => null);

    for (const pi of order) {
        const player = players[pi]!;
        const teammates = assigned.filter(
            (s, i): s is { x: number; y: number } => !!s && players[i]!.teamId === player.teamId
        );
        const others = assigned.filter(
            (s, i): s is { x: number; y: number } => !!s && players[i]!.teamId !== player.teamId
        );

        let bestIdx = 0;
        let bestScore = Infinity;
        for (let si = 0; si < spawns.length; si++) {
            if (used.has(si)) continue;
            const spawn = spawns[si]!;
            let score: number;
            if (teammates.length > 0) {
                score = teammates.reduce((sum, t) => sum + distSq(spawn.x, spawn.y, t.x, t.y), 0);
            } else if (others.length > 0) {
                score = -Math.min(...others.map(o => distSq(spawn.x, spawn.y, o.x, o.y)));
            } else {
                score = si;
            }
            if (score < bestScore) {
                bestScore = score;
                bestIdx = si;
            }
        }
        used.add(bestIdx);
        assigned[pi] = spawns[bestIdx]!;
    }

    return assigned.map((s, i) => s ?? spawns[Math.min(i, spawns.length - 1)]!);
}
