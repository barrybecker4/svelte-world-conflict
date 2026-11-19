import { SNAKE_CONSTANTS } from '#lib/game/constants/gameConstants.js';

/** Death fade alpha in [0, 1]. Alive snakes are fully opaque. */
export function snakeDrawAlpha(alive: boolean, fadeTicksRemaining: number): number {
    if (alive) return 1;
    const fadeMax = SNAKE_CONSTANTS.FADE_SECONDS * SNAKE_CONSTANTS.TICK_RATE_HZ;
    if (fadeMax <= 0) return 0;
    return Math.max(0, Math.min(1, fadeTicksRemaining / fadeMax));
}
