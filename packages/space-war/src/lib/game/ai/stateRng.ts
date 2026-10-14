import {
    getStateRng as getSharedStateRng,
    persistRngState,
    type RandomNumberGenerator
} from 'multiplayer-framework/shared';
import type { SpaceWarState } from '$lib/game/entities/gameTypes';

export function getStateRng(state: SpaceWarState): RandomNumberGenerator {
    return getSharedStateRng(state, { missingSeed: { prefix: 'sw-' } });
}

export { persistRngState };
