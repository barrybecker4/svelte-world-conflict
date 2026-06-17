import type { TankBattleState, TankInput } from '$lib/game/entities/gameTypes';
import { NEUTRAL_TANK_INPUT } from '$lib/game/constants/tankInput';

// 400ms gives ~8 send-intervals of buffer at the 50ms client poll rate.
// 150ms was too tight for transcontinental latency (Japan → US West ~130–160ms
// one-way), causing inputs to expire between consecutive packets under jitter.
export const INPUT_TTL_MS = 400;

export interface SlotInputRecord {
    input: TankInput;
    receivedAt: number;
    seq: number;
}

export function applyInputTTL(
    slotInputs: Map<number, SlotInputRecord>,
    state: TankBattleState,
    now: number
): void {
    for (const player of state.players) {
        if (player.isAI) continue;

        const tank = state.tanks[player.slotIndex];
        if (!tank?.alive) continue;

        const record = slotInputs.get(player.slotIndex);
        if (!record || now - record.receivedAt > INPUT_TTL_MS) {
            tank.input = { ...NEUTRAL_TANK_INPUT };
            continue;
        }

        tank.input = { ...record.input };
    }
}

export function isInputStale(record: SlotInputRecord | undefined, now: number): boolean {
    return !record || now - record.receivedAt > INPUT_TTL_MS;
}
