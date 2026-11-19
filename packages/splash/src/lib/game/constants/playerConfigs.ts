import { SPLASH_CONSTANTS } from '#lib/game/constants/gameConstants.js';

const DEFAULT_NAMES = ['Ripple', 'Surge', 'Cascade', 'Eddy'] as const;

export function getPlayerColor(slotIndex: number): string {
    const colors = SPLASH_CONSTANTS.PLAYER_COLORS;
    return colors[slotIndex % colors.length]!;
}

export function getPlayerDefaultName(slotIndex: number): string {
    return DEFAULT_NAMES[slotIndex] ?? `Player ${slotIndex + 1}`;
}
