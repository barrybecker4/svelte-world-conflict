import type { TankBattleState } from '$lib/game/entities/gameTypes';

export function checkWinCondition(state: TankBattleState): void {
    const alive = state.players
        .map(p => p.slotIndex)
        .filter(slot => {
            const tank = state.tanks[slot];
            return tank?.alive;
        });

    for (const slot of alive) {
        if (!state.eliminated.includes(slot)) {
            // still alive
        }
    }

    const newlyEliminated = state.players
        .map(p => p.slotIndex)
        .filter(slot => {
            const tank = state.tanks[slot];
            return tank && !tank.alive && !state.eliminated.includes(slot);
        });

    for (const slot of newlyEliminated) {
        state.eliminated.push(slot);
    }

    const stillAlive = state.players
        .map(p => p.slotIndex)
        .filter(slot => state.tanks[slot]?.alive);

    if (state.phase !== 'playing') return;

    if (stillAlive.length === 1) {
        state.phase = 'finished';
        state.winnerId = stillAlive[0];
    } else if (stillAlive.length === 0) {
        state.phase = 'finished';
        state.winnerId = undefined;
    }
}
