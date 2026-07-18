import type { WarfrontState } from '$lib/game/entities/gameTypes';

export function checkWinCondition(state: WarfrontState): void {
    if (state.phase === 'finished') return;

    const alive = state.players.filter(p => !p.eliminated);
    if (alive.length > 1) return;
    // Solo sandbox games (1 player) only end when that player is eliminated.
    if (state.players.length === 1 && alive.length === 1) return;

    state.winnerId = alive[0]?.slotIndex;
    state.phase = 'finished';
}
