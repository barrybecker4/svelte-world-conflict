import type { Player, SpaceWarState } from '#lib/game/entities/gameTypes.js';
import { compareByScore } from '#lib/game/ui/leaderboard.js';

/** Most kills wins; fewer deaths breaks a kills tie; a full tie for first is a draw. */
export function pickWinnerId(players: Player[]): number | undefined {
    const ranked = [...players].sort(compareByScore);
    const [first, second] = ranked;
    if (!first) return undefined;
    if (second && compareByScore(first, second) === 0) return undefined;
    return first.slotIndex;
}

export function checkWinCondition(state: SpaceWarState): void {
    if (state.phase === 'finished') return;
    state.winnerId = pickWinnerId(state.players);
    state.phase = 'finished';
}
