import type { SpaceWarState } from '#lib/game/entities/gameTypes.js';

export function checkWinCondition(state: SpaceWarState): void {
    if (state.phase === 'finished') return;

    let winnerId: number | undefined;
    let maxKills = -1;
    let minDeaths = Infinity;

    for (const player of state.players) {
        if (player.kills > maxKills || (player.kills === maxKills && player.deaths < minDeaths)) {
            maxKills = player.kills;
            minDeaths = player.deaths;
            winnerId = player.slotIndex;
        }
    }

    state.winnerId = winnerId;
    state.phase = 'finished';
}
