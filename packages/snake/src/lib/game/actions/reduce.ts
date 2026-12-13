import type { SnakeState } from '#lib/game/entities/gameTypes.js';
import { processSnakeAI } from '#lib/game/ai/SnakeAI.js';
import { killSnake } from '#lib/game/simulation/collisions.js';
import { checkRoundEnd } from '#lib/game/simulation/rounds.js';
import { simulateTick } from '#lib/game/simulation/tick.js';
import type { SnakeAction } from './types';

function canAcceptPlayerAction(state: SnakeState, slotIndex: number): boolean {
    if (state.phase !== 'playing') return false;
    const snake = state.snakes[slotIndex];
    return !!snake?.alive;
}

function applyTurn(state: SnakeState, slotIndex: number, direction: -1 | 1): void {
    if (!canAcceptPlayerAction(state, slotIndex)) return;
    const snake = state.snakes[slotIndex]!;
    const deg = state.gameplaySettings.turnAngleDegrees;
    snake.heading += direction * ((deg * Math.PI) / 180);
}

function applyResign(state: SnakeState, slotIndex: number): void {
    if (state.phase !== 'playing' && state.phase !== 'countdown') return;
    const snake = state.snakes[slotIndex];
    if (!snake?.alive) return;
    killSnake(state, snake, 'self');
    if (state.phase === 'playing') {
        checkRoundEnd(state);
    }
}

/** Deterministic state transition for one authoritative action. Mutates and returns `state`. */
export function reduceSnake(state: SnakeState, action: SnakeAction): SnakeState {
    switch (action.type) {
        case 'turn':
            applyTurn(state, action.slotIndex, action.direction);
            break;
        case 'tickFrame':
            processSnakeAI(state);
            simulateTick(state);
            // Client-driven rooms sequence only non-tick actions; sim progress is `state.tick`.
            return state;
        case 'resign':
            applyResign(state, action.slotIndex);
            break;
        case 'idleTimeout':
            state.phase = 'finished';
            state.endReason = 'idle_timeout';
            // Idle end is a no-result: clear match and round credit so standings
            // do not show wins from earlier rounds of an abandoned match.
            state.matchWinnerIds = undefined;
            state.roundWinnerId = undefined;
            for (const slot of Object.keys(state.roundWins)) {
                state.roundWins[Number(slot)] = 0;
            }
            break;
        default:
            return state;
    }
    state.actionSeq++;
    return state;
}
