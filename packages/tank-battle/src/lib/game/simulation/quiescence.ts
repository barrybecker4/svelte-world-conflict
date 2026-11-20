import { isNeutralControl } from '#lib/game/constants/tankControl.js';
import type { TankBattleState } from '#lib/game/entities/gameTypes.js';

/** True when no simulation step would change visible or gameplay state. */
export function isTankBattleQuiescent(state: TankBattleState): boolean {
    if (state.phase === 'finished') {
        return true;
    }

    if (state.phase === 'countdown') {
        return false;
    }

    if (state.bullets.length > 0) {
        return false;
    }

    for (const player of state.players) {
        if (!player.isAI) {
            continue;
        }
        const tank = state.tanks[player.slotIndex];
        if (tank?.alive) {
            return false;
        }
    }

    if (state.phase !== 'playing') {
        return false;
    }

    for (const player of state.players) {
        const tank = state.tanks[player.slotIndex];
        if (!tank?.alive) {
            continue;
        }
        if (tank.firePending) {
            return false;
        }
        if (!isNeutralControl(tank.control) || tank.controlLatch) {
            return false;
        }
        if (tank.vx !== 0 || tank.vy !== 0) {
            return false;
        }
    }

    return true;
}
