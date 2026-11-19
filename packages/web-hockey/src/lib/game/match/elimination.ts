import type { WebHockeyState } from '#lib/game/entities/gameTypes.js';

/** End the match when fewer than two seats remain, or when no humans remain. */
export function checkMatchEndByElimination(state: WebHockeyState): void {
    if (state.phase === 'finished') return;

    const active = state.players.filter(p => !state.eliminated.includes(p.slotIndex));
    const activeHumans = active.filter(p => !p.isAI);

    // Do not leave the table running on AI alone once every human has left.
    if (activeHumans.length === 0) {
        state.phase = 'finished';
        state.endReason = 'no_humans';
        state.winnerId = undefined;
        return;
    }

    if (active.length < 2) {
        state.phase = 'finished';
        if (active.length === 1) {
            state.winnerId = active[0]!.slotIndex;
        }
    }
}
