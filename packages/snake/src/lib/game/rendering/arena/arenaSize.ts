import type { SnakeState } from '#lib/game/entities/gameTypes.js';

/** Single source for canvas / CSS arena dimensions. */
export function arenaSize(state: SnakeState): { width: number; height: number } {
    return {
        width: state.gameplaySettings.arenaWidth,
        height: state.gameplaySettings.arenaHeight
    };
}
