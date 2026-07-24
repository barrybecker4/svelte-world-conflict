import { SNAKE_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { SnakeState } from '$lib/game/entities/gameTypes';
import { resolveCollisions } from './collisions';
import { tryEatFood } from './food';
import { trimPolylineToLength } from './geometry';
import { advanceFromInterstitial, checkRoundEnd } from './rounds';

function moveSnakes(state: SnakeState): void {
    const dt = SNAKE_CONSTANTS.TICK_MS / 1000;
    const step = state.gameplaySettings.speedUnitsPerSec * dt;

    for (const snake of Object.values(state.snakes)) {
        if (!snake.alive) {
            if (snake.fadeTicksRemaining > 0) {
                snake.fadeTicksRemaining -= 1;
            }
            continue;
        }

        const head = snake.path[0]!;
        const nx = head.x + Math.cos(snake.heading) * step;
        const ny = head.y + Math.sin(snake.heading) * step;
        snake.path.unshift({ x: nx, y: ny });
        trimPolylineToLength(snake.path, snake.length);
        tryEatFood(state, snake);
        trimPolylineToLength(snake.path, snake.length);
    }
}

export function simulateTick(state: SnakeState): void {
    state.tick += 1;

    if (state.phase === 'countdown') {
        state.countdownTicksRemaining -= 1;
        if (state.countdownTicksRemaining <= 0) {
            state.phase = 'playing';
            state.countdownTicksRemaining = 0;
        }
        return;
    }

    if (state.phase === 'interstitial') {
        state.interstitialTicksRemaining -= 1;
        // Still tick fades during interstitial
        for (const snake of Object.values(state.snakes)) {
            if (!snake.alive && snake.fadeTicksRemaining > 0) {
                snake.fadeTicksRemaining -= 1;
            }
        }
        if (state.interstitialTicksRemaining <= 0) {
            advanceFromInterstitial(state);
        }
        return;
    }

    if (state.phase === 'finished') {
        return;
    }

    // playing
    moveSnakes(state);
    resolveCollisions(state);
    checkRoundEnd(state);
}
