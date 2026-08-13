import type { VisionGrid } from '$lib/game/simulation/map/vision';
import { isPointVisible } from '$lib/game/simulation/map/vision';

/**
 * Drop a structure ghost only when the player can see the cell
 * (so out-of-vision destruction does not leak via ghost disappearance).
 */
export function shouldDropGhostOnStructureGone(
    fogOn: boolean,
    vision: VisionGrid | null,
    x: number,
    y: number
): boolean {
    if (!fogOn || !vision) return true;
    return isPointVisible(vision, x, y);
}

export function ghostSpriteVisible(fogOn: boolean, liveEntityVisible: boolean): boolean {
    if (!fogOn) return false;
    return !liveEntityVisible;
}
