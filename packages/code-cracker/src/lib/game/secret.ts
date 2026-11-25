import type { ColorIndex, CodeCrackerState } from './types';
import { assertValidPegs } from './pegValidation';

export function setSecretDraft(state: CodeCrackerState, pegs: ColorIndex[]): CodeCrackerState {
    if (state.secretLocked) throw new Error('Secret is already locked');
    const { positions, numColors } = state.options;
    assertValidPegs(pegs, positions, numColors, 'Secret');
    return { ...state, secret: [...pegs] };
}

export function lockSecret(state: CodeCrackerState, now = Date.now()): CodeCrackerState {
    if (state.secretLocked) throw new Error('Secret is already locked');
    const { positions, numColors } = state.options;
    if (state.secret.length !== positions) {
        throw new Error('Secret must be fully set before locking');
    }
    assertValidPegs(state.secret, positions, numColors, 'Secret');
    return {
        ...state,
        secretLocked: true,
        secretLockedAt: now,
        secret: [...state.secret]
    };
}

export function generateRandomSecret(
    positions: number,
    numColors: number,
    rng = Math.random
): ColorIndex[] {
    const out: ColorIndex[] = [];
    for (let i = 0; i < positions; i++) {
        out.push(Math.floor(rng() * numColors));
    }
    return out;
}

export function lockRandomSecret(
    state: CodeCrackerState,
    now = Date.now(),
    rng = Math.random
): CodeCrackerState {
    const secret = generateRandomSecret(state.options.positions, state.options.numColors, rng);
    return lockSecret({ ...state, secret }, now);
}
