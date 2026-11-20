import { NEUTRAL_STEER, NEUTRAL_THRUST } from '#lib/game/constants/tankControl.js';
import type { TankBattleState } from '#lib/game/entities/gameTypes.js';
import { processTankAI } from '#lib/game/ai/TankAI.js';
import { checkWinCondition } from '#lib/game/simulation/winCondition.js';
import { simulateTick } from '#lib/game/simulation/tick.js';
import type { TankBattleAction } from './types';

function canAcceptPlayerAction(state: TankBattleState, slotIndex: number): boolean {
    if (state.phase !== 'playing') return false;
    const tank = state.tanks[slotIndex];
    return tank?.alive;
}

function applyResign(state: TankBattleState, slotIndex: number): void {
    if (state.phase !== 'playing') return;

    const tank = state.tanks[slotIndex];
    if (!tank?.alive) return;

    tank.alive = false;
    tank.health = 0;
    checkWinCondition(state);
}

/** Deterministic state transition for one authoritative action. Mutates and returns `state`. */
export function reduceTankBattle(state: TankBattleState, action: TankBattleAction): TankBattleState {
    switch (action.type) {
        case 'steer': {
            if (!canAcceptPlayerAction(state, action.slotIndex)) break;
            const tank = state.tanks[action.slotIndex]!;
            tank.control.steer = action.direction;
            if (action.direction !== NEUTRAL_STEER) {
                tank.controlLatch = { ...tank.controlLatch, steer: action.direction };
            }
            break;
        }
        case 'thrust': {
            if (!canAcceptPlayerAction(state, action.slotIndex)) break;
            const tank = state.tanks[action.slotIndex]!;
            tank.control.thrust = action.direction;
            if (action.direction !== NEUTRAL_THRUST) {
                tank.controlLatch = { ...tank.controlLatch, thrust: action.direction };
            }
            break;
        }
        case 'fire': {
            if (!canAcceptPlayerAction(state, action.slotIndex)) break;
            state.tanks[action.slotIndex]!.firePending = true;
            break;
        }
        case 'tickFrame':
            processTankAI(state);
            simulateTick(state);
            break;
        case 'resign':
            applyResign(state, action.slotIndex);
            break;
        case 'idleTimeout':
            state.phase = 'finished';
            state.endReason = 'idle_timeout';
            state.winnerId = undefined;
            break;
        default: {
            return state;
        }
    }
    state.actionSeq++;
    return state;
}
