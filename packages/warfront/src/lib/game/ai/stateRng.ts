import {
    getStateRng as getSharedStateRng,
    persistRngState,
    type RandomNumberGenerator
} from 'multiplayer-framework/shared';
import type { WarfrontState } from '#lib/game/entities/gameTypes.js';

export function getStateRng(state: WarfrontState): RandomNumberGenerator {
    return getSharedStateRng(state, { missingSeed: { prefix: 'wf-' } });
}

export { persistRngState };
