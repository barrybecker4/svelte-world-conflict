import { maxPlayersFromSlotConfig } from 'multiplayer-framework/shared';
import type { GameRecord } from './types';

export function maxPlayersForGame(game: Pick<GameRecord, 'pendingConfiguration' | 'players'>): number {
    const slots = game.pendingConfiguration?.playerSlots ?? [];
    return maxPlayersFromSlotConfig(slots, game.players.length);
}

export function maxPlayersFromConfiguredSlots(
    playerSlots: Array<{ slotIndex: number; type: string }> | undefined
): number | undefined {
    if (!playerSlots?.length) return undefined;
    const enabled = playerSlots.filter(s => s.type !== 'Disabled');
    if (enabled.length === 0) return undefined;
    return Math.max(...enabled.map(s => s.slotIndex)) + 1;
}
