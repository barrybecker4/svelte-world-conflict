import type { GameRecord } from './types';

export function hasOpenSlots(game: Pick<GameRecord, 'pendingConfiguration' | 'players'>): boolean {
    const slots = game.pendingConfiguration?.playerSlots;
    if (!slots) return false;
    const players = game.players ?? [];
    return slots.some(slot => slot.type === 'Open' && !players.some(p => p.slotIndex === slot.slotIndex));
}
