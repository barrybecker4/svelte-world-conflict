import { SNAKE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { SnakeState } from '#lib/game/entities/gameTypes.js';
import { resolveCollisions } from './collisions';
import { tryEatFood } from './food';
import { trimPolylineToLength } from './geometry';
import { advanceFromInterstitial, checkRoundEnd } from './rounds';

function tickFades(state: SnakeState): void {
    for (const snake of Object.values(state.snakes)) {
        if (!snake.alive && snake.fadeTicksRemaining > 0) {
            snake.fadeTicksRemaining -= 1;
        }
    }
}

function moveLivingSnakes(state: SnakeState): void {
    const dt = SNAKE_CONSTANTS.TICK_MS / 1000;
    const step = state.gameplaySettings.speedUnitsPerSec * dt;

    for (const snake of Object.values(state.snakes)) {
        if (!snake.alive) continue;

        const head = snake.path[0]!;
        const nx = head.x + Math.cos(snake.heading) * step;
        const ny = head.y + Math.sin(snake.heading) * step;
        snake.path.unshift({ x: nx, y: ny });
        trimPolylineToLength(snake.path, snake.length);
        tryEatFood(state, snake);
        trimPolylineToLength(snake.path, snake.length);
    }
}

function tickCountdown(state: SnakeState): void {
    state.countdownTicksRemaining -= 1;
    if (state.countdownTicksRemaining <= 0) {
        state.phase = 'playing';
        state.countdownTicksRemaining = 0;
    }
}

function tickInterstitial(state: SnakeState): void {
    state.interstitialTicksRemaining -= 1;
    tickFades(state);
    if (state.interstitialTicksRemaining <= 0) {
        advanceFromInterstitial(state);
    }
}

export function simulateTick(state: SnakeState): void {
    state.tick += 1;

    if (state.phase === 'countdown') {
        tickCountdown(state);
        return;
    }

    if (state.phase === 'interstitial') {
        tickInterstitial(state);
        return;
    }

    if (state.phase === 'finished') {
        return;
    }

    moveLivingSnakes(state);
    tickFades(state);
    resolveCollisions(state);
    checkRoundEnd(state);
}
