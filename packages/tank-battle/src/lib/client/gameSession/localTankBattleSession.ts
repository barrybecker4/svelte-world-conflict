import { createLocalTickSession, type LocalTickSession } from 'multiplayer-framework/client';
import type { TankBattleAction } from '#lib/game/actions/types.js';
import type { TankBattleState } from '#lib/game/entities/gameTypes.js';
import { TANK_BATTLE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { TankBattleSyncClient } from '#lib/client/sync/TankBattleSyncClient.js';

export type LocalTankBattleSession = LocalTickSession<TankBattleAction>;

/** Browser-authoritative play loop for `playMode: local` (≤1 human). */
export function createLocalTankBattleSession(options: {
    sync: TankBattleSyncClient;
    onFinished: (state: TankBattleState) => void;
    tickMs?: number;
}): LocalTankBattleSession {
    return createLocalTickSession({
        sync: options.sync,
        createTickAction: () => ({ type: 'tickFrame' }),
        isFinished: state => state.phase === 'finished',
        onFinished: options.onFinished,
        tickMs: options.tickMs ?? TANK_BATTLE_CONSTANTS.TICK_MS
    });
}
