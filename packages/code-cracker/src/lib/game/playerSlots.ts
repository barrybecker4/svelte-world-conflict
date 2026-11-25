import type { Player } from './types';

export function guesserSlots(players: Player[]): number[] {
    return players.filter(p => p.role === 'guesser').map(p => p.slotIndex);
}

/** "Master", or "Guesser N" numbered in seat order skipping the Master; same on setup and in the waiting room. */
export function seatRoleLabel(slotIndex: number, masterSlotIndex: number): string {
    if (slotIndex === masterSlotIndex) return 'Master';
    return `Guesser ${slotIndex < masterSlotIndex ? slotIndex + 1 : slotIndex}`;
}
