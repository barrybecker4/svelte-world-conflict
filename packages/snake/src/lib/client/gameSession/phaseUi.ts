import { SNAKE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { GamePhase } from '#lib/game/constants/gameConstants.js';
import type { SnakeEntity } from '#lib/game/entities/gameTypes.js';

export function isPlayerSpectating(
    localSlotIndex: number | null,
    snakes: Record<number, SnakeEntity>
): boolean {
    if (localSlotIndex === null) return false;
    const snake = snakes[localSlotIndex];
    return snake !== undefined && !snake.alive;
}

export function formatCountdownText(phase: GamePhase, countdownTicksRemaining: number): string {
    if (phase === 'interstitial') return 'Next round…';
    if (phase !== 'countdown') return '';
    if (countdownTicksRemaining <= 0) return 'GO!';
    const seconds = Math.ceil(countdownTicksRemaining / SNAKE_CONSTANTS.TICK_RATE_HZ);
    return String(seconds);
}

export function didPhaseJustFinish(prevPhase: GamePhase, newPhase: GamePhase): boolean {
    return newPhase === 'finished' && prevPhase !== 'finished';
}

export function countdownSecond(phase: GamePhase, ticksRemaining: number): number | null {
    if (phase !== 'countdown' || ticksRemaining <= 0) return null;
    return Math.ceil(ticksRemaining / SNAKE_CONSTANTS.TICK_RATE_HZ);
}
