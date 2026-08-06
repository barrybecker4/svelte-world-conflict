import { createLocalTickSession, type LocalTickSession } from 'multiplayer-framework/client';
import type { TankBattleAction } from '$lib/game/actions/types';
import type { TankBattleState } from '$lib/game/entities/gameTypes';
import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { TankBattleSyncClient } from '$lib/client/sync/TankBattleSyncClient';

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
