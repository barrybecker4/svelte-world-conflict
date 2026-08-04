import { RandomNumberGenerator } from 'multiplayer-framework/shared';
import type { SnakeState } from '$lib/game/entities/gameTypes';

export function getStateRng(state: SnakeState): RandomNumberGenerator {
    if (!state.rngSeed) {
        throw new Error(`SnakeState ${state.gameId} is missing rngSeed`);
    }
    if (state.rngState != null) {
        return new RandomNumberGenerator(state.rngSeed, state.rngState);
    }
    return new RandomNumberGenerator(state.rngSeed);
}

export function persistRngState(state: SnakeState, rng: RandomNumberGenerator): void {
    const saved = rng.getState();
    state.rngSeed = saved.seed;
    state.rngState = saved.state;
}
