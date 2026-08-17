import { SPLASH_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { PlayerSlot } from '$lib/game/entities/gameTypes';

export function getPlayerColor(slotIndex: number): string {
    const colors = SPLASH_CONSTANTS.PLAYER_COLORS;
    return colors[slotIndex % colors.length]!;
}

export function getPlayerDefaultName(slotIndex: number): string {
    return `Player ${slotIndex + 1}`;
}

export const DEFAULT_PLAYER_SLOTS: PlayerSlot[] = [
    { slotIndex: 0, type: 'Set', name: 'Player 1' },
    { slotIndex: 1, type: 'AI', name: 'CPU', difficulty: 'medium' },
    { slotIndex: 2, type: 'Disabled' },
    { slotIndex: 3, type: 'Disabled' }
];
