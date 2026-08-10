import { WEB_HOCKEY_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { GoalDef, MalletState, PuckState, TableGeometry, WallSegment } from '$lib/game/entities/gameTypes';

function clampSpeed(vx: number, vy: number, max: number): { vx: number; vy: number } {
    const s = Math.hypot(vx, vy);
    if (s <= max || s < 1e-9) return { vx, vy };
    const k = max / s;
    return { vx: vx * k, vy: vy * k };
}

/** Reflect puck velocity on a wall segment if overlapping. */
export function bouncePuckOffWalls(puck: PuckState, walls: WallSegment[], radius: number): void {
    for (const w of walls) {
        const abx = w.bx - w.ax;
        const aby = w.by - w.ay;
        const len2 = abx * abx + aby * aby || 1;
        const t = Math.max(0, Math.min(1, ((puck.x - w.ax) * abx + (puck.y - w.ay) * aby) / len2));
        const cx = w.ax + abx * t;
        const cy = w.ay + aby * t;
        let nx = puck.x - cx;
        let ny = puck.y - cy;
        const d = Math.hypot(nx, ny);
        if (d >= radius || d < 1e-9) continue;
        nx /= d;
        ny /= d;
        // Push out
        puck.x = cx + nx * radius;
        puck.y = cy + ny * radius;
        const vn = puck.vx * nx + puck.vy * ny;
        if (vn < 0) {
            const e = WEB_HOCKEY_CONSTANTS.WALL_RESTITUTION;
            puck.vx -= (1 + e) * vn * nx;
            puck.vy -= (1 + e) * vn * ny;
        }
    }
}

/**
 * If puck center crossed a goal mouth outward, return that goal's slotIndex.
 * Sealed goals are treated as walls (caller should include seal segments in walls).
 */
export function checkGoalScore(
    puck: PuckState,
    prevX: number,
    prevY: number,
    goals: GoalDef[],
    radius: number
): number | null {
    for (const g of goals) {
        if (g.sealed) continue;
        // Distance from puck to goal segment
        const abx = g.bx - g.ax;
        const aby = g.by - g.ay;
        const len2 = abx * abx + aby * aby || 1;
        const t = Math.max(0, Math.min(1, ((puck.x - g.ax) * abx + (puck.y - g.ay) * aby) / len2));
        const cx = g.ax + abx * t;
        const cy = g.ay + aby * t;
        const d = Math.hypot(puck.x - cx, puck.y - cy);
        if (d > radius + 2) continue;
        // Crossing outward: previous was more inward than current
        const prevAlong = (prevX - g.midX) * g.outwardX + (prevY - g.midY) * g.outwardY;
        const nowAlong = (puck.x - g.midX) * g.outwardX + (puck.y - g.midY) * g.outwardY;
        if (nowAlong > 0 && prevAlong <= radius) {
            return g.slotIndex;
        }
        // Also if fully past the goal line with center near mouth
        if (nowAlong > radius * 0.5 && t > 0.05 && t < 0.95) {
            return g.slotIndex;
        }
    }
    return null;
}

export interface MalletHit {
    slotIndex: number;
    closingSpeed: number;
    nx: number;
    ny: number;
    malletVx: number;
    malletVy: number;
}

/** Find mallet–puck overlaps; pick highest closing speed. */
export function findWinningMalletHit(
    puck: PuckState,
    mallets: MalletState[],
    puckRadius: number,
    malletRadius: number
): MalletHit | null {
    const sumR = puckRadius + malletRadius;
    let best: MalletHit | null = null;

    for (const m of mallets) {
        if (!m.active) continue;
        const dx = puck.x - m.x;
        const dy = puck.y - m.y;
        const d = Math.hypot(dx, dy);
        if (d >= sumR || d < 1e-9) continue;
        const nx = dx / d;
        const ny = dy / d;
        const relVx = puck.vx - m.vx;
        const relVy = puck.vy - m.vy;
        const closing = -(relVx * nx + relVy * ny); // positive if approaching
        if (!best || closing > best.closingSpeed) {
            best = {
                slotIndex: m.slotIndex,
                closingSpeed: closing,
                nx,
                ny,
                malletVx: m.vx,
                malletVy: m.vy
            };
        }
    }
    return best;
}

export function applyMalletImpulse(puck: PuckState, hit: MalletHit, puckRadius: number, malletRadius: number): void {
    // Separate
    const sumR = puckRadius + malletRadius;
    // Reconstruct mallet pos from puck - n * d is messy; just push puck out along normal
    puck.x += hit.nx * 0.5;
    puck.y += hit.ny * 0.5;

    // Transfer: puck takes mallet velocity along normal plus bounce of relative
    const vn = puck.vx * hit.nx + puck.vy * hit.ny;
    const mn = hit.malletVx * hit.nx + hit.malletVy * hit.ny;
    // Set normal component to mallet's with boost
    const boost = Math.max(mn, mn * 0.5 - vn);
    const newVn = Math.max(boost, mn + Math.abs(mn - vn) * 0.35);
    puck.vx += (newVn - vn) * hit.nx;
    puck.vy += (newVn - vn) * hit.ny;

    // Ensure separation from implied contact
    void sumR;
    const clamped = clampSpeed(puck.vx, puck.vy, WEB_HOCKEY_CONSTANTS.MAX_PUCK_SPEED);
    puck.vx = clamped.vx;
    puck.vy = clamped.vy;
}

export function integratePuck(puck: PuckState, dt: number): void {
    puck.x += puck.vx * dt;
    puck.y += puck.vy * dt;
    const f = Math.pow(WEB_HOCKEY_CONSTANTS.PUCK_FRICTION, dt * 60);
    puck.vx *= f;
    puck.vy *= f;
    const clamped = clampSpeed(puck.vx, puck.vy, WEB_HOCKEY_CONSTANTS.MAX_PUCK_SPEED);
    puck.vx = clamped.vx;
    puck.vy = clamped.vy;
}

/** Wall list including sealed goal mouths as solid segments. */
export function effectiveWalls(table: TableGeometry): WallSegment[] {
    const walls = [...table.walls];
    for (const g of table.goals) {
        if (g.sealed) {
            walls.push({ ax: g.ax, ay: g.ay, bx: g.bx, by: g.by });
        }
    }
    return walls;
}
