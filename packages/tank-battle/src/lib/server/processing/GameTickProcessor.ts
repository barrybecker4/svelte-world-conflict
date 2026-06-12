import type { GameRecord } from '$lib/server/storage/types';
import { simulateTick } from '$lib/game/simulation/tick';
import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
import { processTankAI } from '$lib/server/ai/TankAI';

export function processGameTick(gameRecord: GameRecord, now: number): boolean {
    if (!gameRecord.gameState || gameRecord.status !== 'ACTIVE') {
        return false;
    }

    const state = gameRecord.gameState;
    if (state.phase === 'finished') {
        return false;
    }

    const elapsed = now - state.lastTickAt;
    const ticksToRun = Math.floor(elapsed / TANK_BATTLE_CONSTANTS.TICK_MS);

    if (ticksToRun < 1) {
        return false;
    }

    const maxTicks = 10;
    const ticks = Math.min(ticksToRun, maxTicks);

    for (let i = 0; i < ticks; i++) {
        if (state.phase === 'playing') {
            processTankAI(state, now);
        }
        simulateTick(state, now);
        if (gameRecord.gameState.phase === 'finished') {
            gameRecord.status = 'COMPLETED';
            break;
        }
    }

    return true;
}
