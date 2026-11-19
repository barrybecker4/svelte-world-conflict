import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
import { countAlivePlayers } from '#lib/game/ui/selectionSummary.js';
import { aliveTeamIds, teamLabel } from '#lib/game/teams/teams.js';

/** Side-panel match status line for the local commander. */
export function matchStatusLabel(state: WarfrontState, countdownText: string): string {
    if (state.phase === 'countdown' && countdownText) {
        return `Starting in ${countdownText}`;
    }
    if (state.phase === 'finished') {
        if (state.endReason === 'idle_timeout') {
            return 'Ended — idle';
        }
        if (state.winnerTeamId !== undefined) {
            const teammates = state.players.filter(p => p.teamId === state.winnerTeamId);
            if (teammates.length > 1) {
                return `${teamLabel(state.winnerTeamId)} wins`;
            }
            return `${teammates[0]?.name ?? 'Commander'} wins`;
        }
        if (state.winnerId !== undefined) {
            const winner = state.players.find(p => p.slotIndex === state.winnerId);
            return `${winner?.name ?? 'Commander'} wins`;
        }
        return 'Battle over';
    }
    const teams = aliveTeamIds(state);
    if (state.gameplaySettings.matchMode === 'teams' && teams.length > 0) {
        return `${teams.length} team${teams.length === 1 ? '' : 's'} standing`;
    }
    const aliveCount = countAlivePlayers(state);
    return `${aliveCount} commander${aliveCount === 1 ? '' : 's'} standing`;
}
