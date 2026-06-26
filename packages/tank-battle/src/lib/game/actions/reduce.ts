import type { TankBattleState, TankInput } from '$lib/game/entities/gameTypes';
import { processTankAI } from '$lib/game/ai/TankAI';
import { checkWinCondition } from '$lib/game/simulation/winCondition';
import { simulateTick } from '$lib/game/simulation/tick';
import type { TankBattleAction } from './types';

function applyFrameInputs(state: TankBattleState, inputs: Array<{ slotIndex: number; input: TankInput }>): void {
    for (const { slotIndex, input } of inputs) {
        const tank = state.tanks[slotIndex];
        if (!tank?.alive) continue;
        tank.input = { ...input };
        if (input.fire) {
            tank.firePressed = true;
        }
    }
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
        case 'tickFrame':
            applyFrameInputs(state, action.inputs);
            processTankAI(state);
            simulateTick(state);
            break;
        case 'resign':
            applyResign(state, action.slotIndex);
            break;
        default: {
            const _exhaustive: never = action;
            return state;
        }
    }
    state.actionSeq++;
    return state;
}
