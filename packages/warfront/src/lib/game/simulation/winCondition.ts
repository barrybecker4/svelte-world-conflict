import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
import { alivePlayers, aliveTeamIds } from '#lib/game/teams/teams.js';

export function checkWinCondition(state: WarfrontState): void {
    if (state.phase === 'finished') return;

    const alive = alivePlayers(state);
    const teams = aliveTeamIds(state);
    if (teams.length > 1) return;
    // Solo sandbox games (1 player) only end when that player is eliminated.
    if (state.players.length === 1 && alive.length === 1) return;

    const winnerTeamId = teams[0];
    state.winnerTeamId = winnerTeamId;
    state.winnerId = alive[0]?.slotIndex;
    state.phase = 'finished';
    if (state.gameplaySettings.matchMode === 'ffa' && state.winnerId !== undefined) {
        const winner = alive[0];
        if (winner) winner.finishPlace = 1;
    }
}
