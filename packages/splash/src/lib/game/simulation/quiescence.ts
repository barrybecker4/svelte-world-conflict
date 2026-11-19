import type { SplashState } from '#lib/game/entities/gameTypes.js';

export function isSplashQuiescent(state: SplashState): boolean {
    return state.phase === 'finished';
}
