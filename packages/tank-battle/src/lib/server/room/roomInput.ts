import type { TankBattleState, TankInput } from '$lib/game/entities/gameTypes';
import { NEUTRAL_TANK_INPUT } from '$lib/game/constants/tankInput';

/** ~400ms at 20 Hz — successor to wall-clock INPUT_TTL_MS. */
export const INPUT_HOLD_TICKS = 8;

export interface SlotInputRecord {
    input: TankInput;
    lastInputTick: number;
    seq: number;
}

export function collectInputsForTick(
    slotInputs: Map<number, SlotInputRecord>,
    state: TankBattleState,
    currentTick: number
): Array<{ slotIndex: number; input: TankInput }> {
    const result: Array<{ slotIndex: number; input: TankInput }> = [];

    for (const player of state.players) {
        if (player.isAI) continue;

        const tank = state.tanks[player.slotIndex];
        if (!tank?.alive) continue;

        const record = slotInputs.get(player.slotIndex);
        const held =
            record != null && currentTick - record.lastInputTick <= INPUT_HOLD_TICKS;
        result.push({
            slotIndex: player.slotIndex,
            input: held ? { ...record!.input } : { ...NEUTRAL_TANK_INPUT }
        });
    }

    return result;
}
