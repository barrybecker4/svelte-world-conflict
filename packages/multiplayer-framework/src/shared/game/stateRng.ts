import { RandomNumberGenerator } from './RandomNumberGenerator';

export type RngFields = {
    gameId: string;
    rngSeed?: string;
    rngState?: unknown;
};

export type MissingSeedPolicy = 'throw' | { prefix: string };

/**
 * Restore or create a RandomNumberGenerator bound to mutable game-state RNG fields.
 * `missingSeed: 'throw'` requires rngSeed (Snake). `{ prefix }` synthesizes `${prefix}${gameId}`.
 */
export function getStateRng(
    state: RngFields,
    opts: { missingSeed: MissingSeedPolicy }
): RandomNumberGenerator {
    if (state.rngSeed && state.rngState != null) {
        return new RandomNumberGenerator(state.rngSeed, state.rngState);
    }
    if (state.rngSeed) {
        return new RandomNumberGenerator(state.rngSeed);
    }
    if (opts.missingSeed === 'throw') {
        throw new Error(`State ${state.gameId} is missing rngSeed`);
    }
    const seed = `${opts.missingSeed.prefix}${state.gameId}`;
    state.rngSeed = seed;
    const rng = new RandomNumberGenerator(seed);
    persistRngState(state, rng);
    return rng;
}

export function persistRngState(state: RngFields, rng: RandomNumberGenerator): void {
    const saved = rng.getState();
    state.rngSeed = saved.seed;
    state.rngState = saved.state;
}
