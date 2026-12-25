import type { JoinGameResult, WaitingRoomCreatorRecord } from 'shared-ui';

export function buildWaitingRoomJoinResult(slotIndex: number, name: string): JoinGameResult {
    return { success: true, player: { slotIndex, name } };
}

/**
 * The Waiting Room Shell re-saves a joined seat with the slot index as `playerId`.
 * Leave and in-game actions need the server's UUID, so the stored one wins for that seat.
 */
export function preserveWaitingRoomPlayerId(
    existing: WaitingRoomCreatorRecord | null,
    incoming: WaitingRoomCreatorRecord
): WaitingRoomCreatorRecord {
    const sameSeat = existing?.playerSlotIndex === incoming.playerSlotIndex;
    const isSlotIndexId = /^\d+$/.test(incoming.playerId);
    if (!existing?.playerId || !sameSeat || !isSlotIndexId) return incoming;
    return { ...incoming, playerId: existing.playerId };
}
