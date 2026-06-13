import type { TankBattleState, TankInput } from '$lib/game/entities/gameTypes';

export const INPUT_TTL_MS = 150;

export const NEUTRAL_INPUT: TankInput = {
    rotateLeft: false,
    rotateRight: false,
    thrustForward: false,
    thrustReverse: false,
    fire: false
};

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
            tank.input = { ...NEUTRAL_INPUT };
            continue;
        }

        tank.input = { ...record.input };
    }
}

export function isInputStale(record: SlotInputRecord | undefined, now: number): boolean {
    return !record || now - record.receivedAt > INPUT_TTL_MS;
}
