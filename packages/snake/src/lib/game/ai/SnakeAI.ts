import type { SnakeState } from '#lib/game/entities/gameTypes.js';
import { decideAiTurn } from './decideTurn';
import { getStateRng, persistRngState } from './stateRng';

/** AI applies discrete turns; prefers straight and avoids self-collision. */
export function processSnakeAI(state: SnakeState): void {
    if (state.phase !== 'playing') return;

    const rng = getStateRng(state);
    const turnAngleDegrees = state.gameplaySettings.turnAngleDegrees;
    const turnRad = (turnAngleDegrees * Math.PI) / 180;

    for (const player of state.players) {
        if (!player.isAI) continue;
        const snake = state.snakes[player.slotIndex];
        if (!snake?.alive) continue;
        decideAiTurn(state, snake, player.difficulty, turnAngleDegrees, turnRad, rng);
    }

    persistRngState(state, rng);
}
