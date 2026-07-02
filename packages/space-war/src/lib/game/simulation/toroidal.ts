import { SPACE_WAR_CONSTANTS } from '$lib/game/constants/gameConstants';

export function wrapCoordinate(value: number, size: number): number {
    let v = value % size;
    if (v < 0) v += size;
    return v;
}

export function wrapPosition(x: number, y: number, width: number, height: number): { x: number; y: number } {
    return {
        x: wrapCoordinate(x, width),
        y: wrapCoordinate(y, height)
    };
}

export function wrappedDelta(ax: number, ay: number, bx: number, by: number, width: number, height: number) {
    let dx = bx - ax;
    let dy = by - ay;
    if (dx > width / 2) dx -= width;
    if (dx < -width / 2) dx += width;
    if (dy > height / 2) dy -= height;
    if (dy < -height / 2) dy += height;
    const distSq = dx * dx + dy * dy;
    return { dx, dy, distSq, dist: Math.sqrt(distSq) };
}

export function defaultWorldSize() {
    return {
        width: SPACE_WAR_CONSTANTS.WORLD_WIDTH,
        height: SPACE_WAR_CONSTANTS.WORLD_HEIGHT
    };
}
