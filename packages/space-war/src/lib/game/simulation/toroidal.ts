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

export function toroidalDelta1D(from: number, to: number, size: number): number {
    if (size <= 0) return to - from;
    let d = to - from;
    d = ((d + size / 2) % size + size) % size - size / 2;
    return d;
}

export function unwrapNearReference(
    x: number,
    y: number,
    refX: number,
    refY: number,
    width: number,
    height: number
): { x: number; y: number } {
    return {
        x: refX + toroidalDelta1D(refX, x, width),
        y: refY + toroidalDelta1D(refY, y, height)
    };
}

export function unwrapBeamEndpoint(
    startX: number,
    startY: number,
    endX: number,
    endY: number,
    width: number,
    height: number
): { endX: number; endY: number } {
    let dx = endX - startX;
    let dy = endY - startY;
    if (width > 0) {
        if (dx > width / 2) dx -= width;
        if (dx < -width / 2) dx += width;
    }
    if (height > 0) {
        if (dy > height / 2) dy -= height;
        if (dy < -height / 2) dy += height;
    }
    return { endX: startX + dx, endY: startY + dy };
}

export function wrappedDelta(ax: number, ay: number, bx: number, by: number, width: number, height: number) {
    const dx = toroidalDelta1D(ax, bx, width);
    const dy = toroidalDelta1D(ay, by, height);
    const distSq = dx * dx + dy * dy;
    return { dx, dy, distSq, dist: Math.sqrt(distSq) };
}

export function defaultWorldSize() {
    return {
        width: SPACE_WAR_CONSTANTS.WORLD_WIDTH,
        height: SPACE_WAR_CONSTANTS.WORLD_HEIGHT
    };
}
