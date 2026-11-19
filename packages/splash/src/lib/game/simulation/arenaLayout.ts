import { SPLASH_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { holeCentersForColors } from '#lib/mpm/occupancy/index.js';

/** Hole / spigot columns for the active color count. */
export function holeCentersForPlayers(colorCount: number, n: number): number[] {
    return holeCentersForColors(colorCount, n, SPLASH_CONSTANTS.GUTTER_CELLS);
}
