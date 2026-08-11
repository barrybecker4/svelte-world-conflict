import { WEB_HOCKEY_CONSTANTS } from '$lib/game/constants/gameConstants';
import type {
    GoalDef,
    MalletState,
    PuckState,
    TableGeometry,
    Vec2,
    WallSegment
} from '$lib/game/entities/gameTypes';

function clampSpeed(vx: number, vy: number, max: number): { vx: number; vy: number } {
    const s = Math.hypot(vx, vy);
    if (s <= max || s < 1e-9) return { vx, vy };
    const k = max / s;
    return { vx: vx * k, vy: vy * k };
}

function reflect(puck: PuckState, nx: number, ny: number): number {
    const vn = puck.vx * nx + puck.vy * ny;
    if (vn >= 0) return 0;
    const e = WEB_HOCKEY_CONSTANTS.WALL_RESTITUTION;
    puck.vx -= (1 + e) * vn * nx;
    puck.vy -= (1 + e) * vn * ny;
    const clamped = clampSpeed(puck.vx, puck.vy, WEB_HOCKEY_CONSTANTS.MAX_PUCK_SPEED);
    puck.vx = clamped.vx;
    puck.vy = clamped.vy;
    return -vn;
}

/** Ray-crossing point-in-polygon (includes boundary as inside). */
export function pointInPolygon(x: number, y: number, verts: Vec2[]): boolean {
    let inside = false;
    const n = verts.length;
    for (let i = 0, j = n - 1; i < n; j = i++) {
        const xi = verts[i]!.x;
        const yi = verts[i]!.y;
        const xj = verts[j]!.x;
        const yj = verts[j]!.y;
        const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
        if (intersect) inside = !inside;
    }
    return inside;
}

function closestOnSegment(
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

/** Bounce puck off a circle collider (wall vertex / goal post). */
export function bouncePuckOffPoint(
    puck: PuckState,
    cx: number,
    cy: number,
    radius: number
): number {
    let nx = puck.x - cx;
    let ny = puck.y - cy;
    const d = Math.hypot(nx, ny);
    if (d >= radius || d < 1e-9) return 0;
    nx /= d;
    ny /= d;
    puck.x = cx + nx * radius;
    puck.y = cy + ny * radius;
    return reflect(puck, nx, ny);
}

/** Reflect puck velocity on wall segments if overlapping. Returns max impact speed. */
export function bouncePuckOffWalls(puck: PuckState, walls: WallSegment[], radius: number): number {
    let maxImpact = 0;
    for (const w of walls) {
        const hit = closestOnSegment(puck.x, puck.y, w.ax, w.ay, w.bx, w.by);
        if (hit.dist >= radius || hit.dist < 1e-9) continue;
        let nx = puck.x - hit.x;
        let ny = puck.y - hit.y;
        const d = Math.hypot(nx, ny) || 1;
        nx /= d;
        ny /= d;
        // Prefer inward normal (toward table center) when nearly colinear
        puck.x = hit.x + nx * radius;
        puck.y = hit.y + ny * radius;
        maxImpact = Math.max(maxImpact, reflect(puck, nx, ny));
    }
    return maxImpact;
}

/** Collide with polygon vertices and open-goal posts. */
export function bouncePuckOffPostsAndVertices(
    puck: PuckState,
    table: TableGeometry,
    radius: number
): number {
    let maxImpact = 0;
    for (const v of table.vertices) {
        maxImpact = Math.max(maxImpact, bouncePuckOffPoint(puck, v.x, v.y, radius));
    }
    for (const g of table.goals) {
        if (g.sealed) continue;
        maxImpact = Math.max(maxImpact, bouncePuckOffPoint(puck, g.ax, g.ay, radius * 0.85));
        maxImpact = Math.max(maxImpact, bouncePuckOffPoint(puck, g.bx, g.by, radius * 0.85));
    }
    return maxImpact;
}

/**
 * If puck center crossed a goal mouth outward, return that goal's slotIndex.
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
        const abx = g.bx - g.ax;
        const aby = g.by - g.ay;
        const elen = Math.hypot(abx, aby) || 1;
        const ux = abx / elen;
        const uy = aby / elen;
        const hit = closestOnSegment(puck.x, puck.y, g.ax, g.ay, g.bx, g.by);
        const lat = (puck.x - g.midX) * ux + (puck.y - g.midY) * uy;
        const half = elen / 2 + radius;
        if (Math.abs(lat) > half) continue;

        const prevAlong = (prevX - g.midX) * g.outwardX + (prevY - g.midY) * g.outwardY;
        const nowAlong = (puck.x - g.midX) * g.outwardX + (puck.y - g.midY) * g.outwardY;

        if (nowAlong > 0 && prevAlong <= radius) return g.slotIndex;
        if (nowAlong > radius * 0.25 && hit.t > 0.02 && hit.t < 0.98) return g.slotIndex;
        // Escaped through mouth and already outside
        if (nowAlong > radius && Math.abs(lat) <= elen / 2 + radius * 0.5) return g.slotIndex;
    }
    return null;
}

/**
 * If the puck is outside the table polygon: score if it left through a goal mouth,
 * otherwise push it back inside and bounce. Returns score slot or wall impact.
 */
export function containPuckOrScore(
    puck: PuckState,
    table: TableGeometry,
    radius: number
): { scored: number | null; wallImpact: number } {
    if (pointInPolygon(puck.x, puck.y, table.vertices)) {
        return { scored: null, wallImpact: 0 };
    }

    // Outside — did we leave through a goal?
    for (const g of table.goals) {
        if (g.sealed) continue;
        const abx = g.bx - g.ax;
        const aby = g.by - g.ay;
        const elen = Math.hypot(abx, aby) || 1;
        const ux = abx / elen;
        const uy = aby / elen;
        const along = (puck.x - g.midX) * g.outwardX + (puck.y - g.midY) * g.outwardY;
        const lat = (puck.x - g.midX) * ux + (puck.y - g.midY) * uy;
        if (along > 0 && Math.abs(lat) <= elen / 2 + radius) {
            return { scored: g.slotIndex, wallImpact: 0 };
        }
    }

    // Escaped through a corner / solid side — project to nearest wall and push inward
    let bestDist = Infinity;
    let bx = table.centerX;
    let by = table.centerY;
    let nx = table.centerX - puck.x;
    let ny = table.centerY - puck.y;

    const walls = effectiveWalls(table);
    for (const w of walls) {
        const hit = closestOnSegment(puck.x, puck.y, w.ax, w.ay, w.bx, w.by);
        if (hit.dist < bestDist) {
            bestDist = hit.dist;
            bx = hit.x;
            by = hit.y;
            // Inward normal: from boundary toward center
            nx = table.centerX - hit.x;
            ny = table.centerY - hit.y;
        }
    }

    let nlen = Math.hypot(nx, ny);
    if (nlen < 1e-9) {
        nx = table.centerX - puck.x;
        ny = table.centerY - puck.y;
        nlen = Math.hypot(nx, ny) || 1;
    }
    nx /= nlen;
    ny /= nlen;

    puck.x = bx + nx * (radius + 0.5);
    puck.y = by + ny * (radius + 0.5);
    // If still outside (odd geometry), yank toward center
    if (!pointInPolygon(puck.x, puck.y, table.vertices)) {
        puck.x = table.centerX * 0.15 + puck.x * 0.85;
        puck.y = table.centerY * 0.15 + puck.y * 0.85;
        const toC = Math.hypot(table.centerX - puck.x, table.centerY - puck.y) || 1;
        nx = (table.centerX - puck.x) / toC;
        ny = (table.centerY - puck.y) / toC;
    }

    const impact = reflect(puck, nx, ny);
    return { scored: null, wallImpact: impact };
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

export function integratePuck(
    puck: PuckState,
    dt: number,
    friction: number = WEB_HOCKEY_CONSTANTS.PUCK_FRICTION
): void {
    puck.x += puck.vx * dt;
    puck.y += puck.vy * dt;
    const f = Math.pow(friction, dt * 60);
    puck.vx *= f;
    puck.vy *= f;
    const clamped = clampSpeed(puck.vx, puck.vy, WEB_HOCKEY_CONSTANTS.MAX_PUCK_SPEED);
    puck.vx = clamped.vx;
    puck.vy = clamped.vy;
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
        const closing = -(relVx * nx + relVy * ny);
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

export function applyMalletImpulse(
    puck: PuckState,
    hit: MalletHit,
    puckRadius: number,
    malletRadius: number
): void {
    const sumR = puckRadius + malletRadius;
    puck.x += hit.nx * 0.5;
    puck.y += hit.ny * 0.5;

    const vn = puck.vx * hit.nx + puck.vy * hit.ny;
    const mn = hit.malletVx * hit.nx + hit.malletVy * hit.ny;
    const boost = Math.max(mn, mn * 0.5 - vn);
    const newVn = Math.max(boost, mn + Math.abs(mn - vn) * 0.35);
    puck.vx += (newVn - vn) * hit.nx;
    puck.vy += (newVn - vn) * hit.ny;

    void sumR;
    const clamped = clampSpeed(puck.vx, puck.vy, WEB_HOCKEY_CONSTANTS.MAX_PUCK_SPEED);
    puck.vx = clamped.vx;
    puck.vy = clamped.vy;
}

/**
 * If the mallet overlaps the puck with enough closing speed, apply impulse and
 * separate. Returns the closing speed when a hit was applied, else null.
 */
export function resolveMalletPuckContact(
    puck: PuckState,
    mallet: MalletState,
    table: TableGeometry,
    puckRadius = WEB_HOCKEY_CONSTANTS.PUCK_RADIUS,
    malletRadius = WEB_HOCKEY_CONSTANTS.MALLET_RADIUS
): number | null {
    const hit = findWinningMalletHit(puck, [mallet], puckRadius, malletRadius);
    if (!hit || hit.closingSpeed < -20) return null;

    applyMalletImpulse(puck, hit, puckRadius, malletRadius);

    const dx = puck.x - mallet.x;
    const dy = puck.y - mallet.y;
    const d = Math.hypot(dx, dy) || 1;
    const need = puckRadius + malletRadius;
    if (d < need) {
        let sepX = dx / d;
        let sepY = dy / d;
        const trialX = mallet.x + sepX * need;
        const trialY = mallet.y + sepY * need;
        if (!pointInPolygon(trialX, trialY, table.vertices)) {
            const toCx = table.centerX - puck.x;
            const toCy = table.centerY - puck.y;
            const clen = Math.hypot(toCx, toCy) || 1;
            sepX = toCx / clen;
            sepY = toCy / clen;
        }
        puck.x = mallet.x + sepX * need;
        puck.y = mallet.y + sepY * need;
    }
    return hit.closingSpeed;
}

/**
 * Move a kinematic mallet from its current pose to (toX, toY), sweeping so a
 * fast flick cannot tunnel through the puck between discrete samples.
 * Returns the strongest closing speed from any contact along the path.
 */
export function sweepMalletMove(
    puck: PuckState,
    mallet: MalletState,
    toX: number,
    toY: number,
    table: TableGeometry,
    puckRadius = WEB_HOCKEY_CONSTANTS.PUCK_RADIUS,
    malletRadius = WEB_HOCKEY_CONSTANTS.MALLET_RADIUS
): number {
    const fromX = mallet.x;
    const fromY = mallet.y;
    const dist = Math.hypot(toX - fromX, toY - fromY);
    const stepLen = (puckRadius + malletRadius) * 0.4;
    const steps = Math.max(1, Math.ceil(dist / stepLen));

    let maxClosing = 0;
    for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        mallet.x = fromX + (toX - fromX) * t;
        mallet.y = fromY + (toY - fromY) * t;
        const closing = resolveMalletPuckContact(puck, mallet, table, puckRadius, malletRadius);
        if (closing !== null) maxClosing = Math.max(maxClosing, closing);
    }

    mallet.x = toX;
    mallet.y = toY;
    const closing = resolveMalletPuckContact(puck, mallet, table, puckRadius, malletRadius);
    if (closing !== null) maxClosing = Math.max(maxClosing, closing);
    return maxClosing;
}
