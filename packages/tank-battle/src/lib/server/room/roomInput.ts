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

export interface InputTTLExpiry {
    slotIndex: number;
    /** Age of the last received input when it expired, -1 if no input was ever received */
    ageMs: number;
}

/**
 * Applies or expires per-slot inputs for the current tick.
 * Returns any slots whose input expired this tick so callers can log them.
 */
export function applyInputTTL(
    slotInputs: Map<number, SlotInputRecord>,
    state: TankBattleState,
    now: number
): InputTTLExpiry[] {
    const expired: InputTTLExpiry[] = [];

    for (const player of state.players) {
        if (player.isAI) continue;

        const tank = state.tanks[player.slotIndex];
        if (!tank?.alive) continue;

        const record = slotInputs.get(player.slotIndex);
        if (!record || now - record.receivedAt > INPUT_TTL_MS) {
            const ageMs = record ? Math.round(now - record.receivedAt) : -1;
            expired.push({ slotIndex: player.slotIndex, ageMs });
            tank.input = { ...NEUTRAL_TANK_INPUT };
            continue;
        }

        tank.input = { ...record.input };
    }

    return expired;
}

export function isInputStale(record: SlotInputRecord | undefined, now: number): boolean {
    return !record || now - record.receivedAt > INPUT_TTL_MS;
}
