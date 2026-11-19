import { advanceMulberry32 } from 'multiplayer-framework/shared';
import type { SplashState } from '#lib/game/entities/gameTypes.js';

/** Deterministic mulberry32 from state.rngState. */
export function nextStateRandom(state: SplashState): number {
    const { state: next, value } = advanceMulberry32(state.rngState);
    state.rngState = next;
    return value;
}
