import {
    getStateRng as getSharedStateRng,
    persistRngState,
    type RandomNumberGenerator
} from 'multiplayer-framework/shared';
import type { SnakeState } from '$lib/game/entities/gameTypes';

export function getStateRng(state: SnakeState): RandomNumberGenerator {
    return getSharedStateRng(state, { missingSeed: 'throw' });
}

export { persistRngState };
