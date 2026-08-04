import { maxPlayersFromSlotConfig } from 'multiplayer-framework/shared';
import type { GameRecord } from './types';

export function maxPlayersForGame(game: Pick<GameRecord, 'pendingConfiguration' | 'players'>): number {
    const slots = game.pendingConfiguration?.playerSlots ?? [];
    return maxPlayersFromSlotConfig(slots, game.players.length);
}
