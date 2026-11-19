import {
    getStateRng as getSharedStateRng,
    persistRngState,
    type RandomNumberGenerator
} from 'multiplayer-framework/shared';
import type { WebHockeyState } from '#lib/game/entities/gameTypes.js';

export function getStateRng(state: WebHockeyState): RandomNumberGenerator {
    return getSharedStateRng(state, { missingSeed: { prefix: 'wh-' } });
}

export { persistRngState };
