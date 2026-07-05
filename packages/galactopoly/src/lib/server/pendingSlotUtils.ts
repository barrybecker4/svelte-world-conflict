import type { Player, PlayerSlot } from '$lib/game/entities/gameTypes';

export function resolveSlotIndex(slot: PlayerSlot, arrayIndex: number): number {
    return slot.slotIndex ?? arrayIndex;
}

export function findPendingSlot(slots: PlayerSlot[], slotIndex: number): PlayerSlot | undefined {
    return slots.find((slot, index) => resolveSlotIndex(slot, index) === slotIndex);
}

export function countUnfilledOpenSlots(
    playerSlots: PlayerSlot[],
    players: Array<Pick<Player, 'slotIndex'>>
): number {
    let count = 0;
    playerSlots.forEach((slot, index) => {
        if (slot.type !== 'Open') return;
        const resolvedIndex = resolveSlotIndex(slot, index);
        if (!players.some(player => player.slotIndex === resolvedIndex)) {
            count++;
        }
    });
    return count;
}

export function countSeatedPlayers(playerSlots: PlayerSlot[], players: Array<Pick<Player, 'slotIndex'>>): number {
    let count = 0;
    playerSlots.forEach((slot, index) => {
        if (slot.type === 'Set' || slot.type === 'AI') {
            count++;
            return;
        }
        if (slot.type === 'Open') {
            const resolvedIndex = resolveSlotIndex(slot, index);
            if (players.some(player => player.slotIndex === resolvedIndex)) {
                count++;
            }
        }
    });
    return count;
}
