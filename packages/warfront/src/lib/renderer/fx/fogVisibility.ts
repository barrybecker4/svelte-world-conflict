import { isPointVisible, type VisionGrid } from '#lib/game/simulation/map/vision.js';

/** True when either endpoint is visible (or fog is off). */
export function isSegmentVisibleUnderFog(
    fogOn: boolean,
    vision: VisionGrid | null,
    fromX: number,
    fromY: number,
    toX: number,
    toY: number
): boolean {
    if (!fogOn || !vision) return true;
    return isPointVisible(vision, fromX, fromY) || isPointVisible(vision, toX, toY);
}

/** True when a point should draw under fog. */
export function isPointVisibleUnderFog(
    fogOn: boolean,
    vision: VisionGrid | null,
    x: number,
    y: number
): boolean {
    if (!fogOn || !vision) return true;
    return isPointVisible(vision, x, y);
}
