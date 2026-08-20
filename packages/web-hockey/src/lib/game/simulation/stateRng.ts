import { RandomNumberGenerator } from 'multiplayer-framework/shared';
import type { WebHockeyState } from '$lib/game/entities/gameTypes';

export function getStateRng(state: WebHockeyState): RandomNumberGenerator {
    if (state.rngSeed && state.rngState != null) {
        return new RandomNumberGenerator(state.rngSeed, state.rngState);
    }
    if (state.rngSeed) {
        return new RandomNumberGenerator(state.rngSeed);
    }
    const seed = `wh-${state.gameId}`;
    state.rngSeed = seed;
    const rng = new RandomNumberGenerator(seed);
    persistRngState(state, rng);
    return rng;
}

export function persistRngState(state: WebHockeyState, rng: RandomNumberGenerator): void {
    const saved = rng.getState();
    state.rngSeed = saved.seed;
    state.rngState = saved.state;
}
