/** Closest point on segment AB to P, with parametric t in [0, 1]. */
export function closestOnSegment(
    px: number,
    py: number,
    ax: number,
    ay: number,
    bx: number,
    by: number
): { x: number; y: number; t: number; dist: number } {
    const abx = bx - ax;
    const aby = by - ay;
    const len2 = abx * abx + aby * aby || 1;
    const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / len2));
    const x = ax + abx * t;
    const y = ay + aby * t;
    return { x, y, t, dist: Math.hypot(px - x, py - y) };
}
