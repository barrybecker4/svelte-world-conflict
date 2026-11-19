import type { Point } from '#lib/game/entities/gameTypes.js';
import { isPathBreak } from '#lib/game/simulation/geometry.js';

/**
 * Infer facing from head → next distinct body point.
 * Skips wrap breaks and coincident points; never faces across a seam.
 */
export function headingFromPath(path: Point[], fallback: number): number {
    const headIndex = path.findIndex(p => !isPathBreak(p));
    if (headIndex < 0) return fallback;

    const head = path[headIndex]!;
    for (let i = headIndex + 1; i < path.length; i++) {
        const next = path[i]!;
        if (isPathBreak(next)) return fallback;
        const dx = head.x - next.x;
        const dy = head.y - next.y;
        if (dx * dx + dy * dy > 0.01) return Math.atan2(dy, dx);
    }
    return fallback;
}
