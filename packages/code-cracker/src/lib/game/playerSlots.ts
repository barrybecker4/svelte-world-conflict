import type { Player } from './types';

export function guesserSlots(players: Player[]): number[] {
    return players.filter(p => p.role === 'guesser').map(p => p.slotIndex);
}
