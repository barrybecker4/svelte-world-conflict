import type { GoalDef, PuckState } from '$lib/game/entities/gameTypes';

function closestOnSegment(
    px: number,
    py: number,
    ax: number,
    ay: number,
    bx: number,
    by: number
): { t: number } {
    const abx = bx - ax;
    const aby = by - ay;
    const len2 = abx * abx + aby * aby || 1;
    const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / len2));
    return { t };
}

/**
 * Strict Goal crossing: puck center moved from on/inside the mouth (along ≤ radius)
 * to outward (along > 0) within the aperture laterally. Returns Goal slotIndex or null.
 */
export function detectGoalScore(
    puck: PuckState,
    prevX: number,
    prevY: number,
    goals: GoalDef[],
    radius: number
): number | null {
    for (const g of goals) {
        if (g.sealed) continue;
        const abx = g.bx - g.ax;
        const aby = g.by - g.ay;
        const elen = Math.hypot(abx, aby) || 1;
        const ux = abx / elen;
        const uy = aby / elen;
        const hit = closestOnSegment(puck.x, puck.y, g.ax, g.ay, g.bx, g.by);
        const lat = (puck.x - g.midX) * ux + (puck.y - g.midY) * uy;
        const half = elen / 2 + radius;
        if (Math.abs(lat) > half) continue;
        if (hit.t <= 0.02 || hit.t >= 0.98) continue;

        const prevAlong = (prevX - g.midX) * g.outwardX + (prevY - g.midY) * g.outwardY;
        const nowAlong = (puck.x - g.midX) * g.outwardX + (puck.y - g.midY) * g.outwardY;

        if (nowAlong > 0 && prevAlong <= radius) return g.slotIndex;
    }
    return null;
}
