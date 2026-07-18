export function lerp(a: number, b: number, t: number): number {
    return a + (b - a) * t;
}

/** Wrap into [0, size). */
export function wrapCoord(value: number, size: number): number {
    if (!(size > 0)) return value;
    let v = value % size;
    if (v < 0) v += size;
    return v;
}

/** Lerp on a 1D torus, taking the shortest wrapped path. */
export function lerpToroidal(a: number, b: number, t: number, size: number): number {
    if (!(size > 0)) return lerp(a, b, t);
    const from = wrapCoord(a, size);
    const to = wrapCoord(b, size);
    let d = to - from;
    d = ((((d + size / 2) % size) + size) % size) - size / 2;
    return wrapCoord(from + d * t, size);
}

/** Lerp between two angles, always taking the shortest arc. */
export function lerpAngle(a: number, b: number, t: number): number {
    let diff = b - a;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    return a + diff * t;
}

/** Normalize an angle to the range [-π, π]. */
export function normalizeAngle(a: number): number {
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a < -Math.PI) a += 2 * Math.PI;
    return a;
}

/** Euclidean distance between two 2D points. */
export function dist2d(a: { x: number; y: number }, b: { x: number; y: number }): number {
    return Math.hypot(b.x - a.x, b.y - a.y);
}

export function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
}
