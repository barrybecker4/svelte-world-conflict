import type { WarfrontState } from '$lib/game/entities/gameTypes';
import { countAlivePlayers } from '$lib/game/ui/selectionSummary';

/** Side-panel match status line for the local commander. */
export function matchStatusLabel(state: WarfrontState, countdownText: string): string {
    if (state.phase === 'countdown' && countdownText) {
        return `Starting in ${countdownText}`;
    }
    if (state.phase === 'finished') {
        if (state.winnerId !== undefined) {
            const winner = state.players.find(p => p.slotIndex === state.winnerId);
            return `${winner?.name ?? 'Commander'} wins`;
        }
        return 'Battle over';
    }
    const aliveCount = countAlivePlayers(state);
    return `${aliveCount} commander${aliveCount === 1 ? '' : 's'} standing`;
}
