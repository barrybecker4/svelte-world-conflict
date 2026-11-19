import {
    getStateRng as getSharedStateRng,
    persistRngState,
    type RandomNumberGenerator
} from 'multiplayer-framework/shared';
import type { TankBattleState } from '#lib/game/entities/gameTypes.js';

export function getStateRng(state: TankBattleState): RandomNumberGenerator {
    return getSharedStateRng(state, { missingSeed: { prefix: 'tb-' } });
}

export { persistRngState };
