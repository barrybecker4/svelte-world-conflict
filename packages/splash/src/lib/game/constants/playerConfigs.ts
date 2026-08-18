import { SPLASH_CONSTANTS } from '$lib/game/constants/gameConstants';

export function getPlayerColor(slotIndex: number): string {
    const colors = SPLASH_CONSTANTS.PLAYER_COLORS;
    return colors[slotIndex % colors.length]!;
}

export function getPlayerDefaultName(slotIndex: number): string {
    return `Player ${slotIndex + 1}`;
}
