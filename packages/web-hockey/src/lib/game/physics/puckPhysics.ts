import { WEB_HOCKEY_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { PuckState, TableGeometry, Vec2, WallSegment } from '$lib/game/entities/gameTypes';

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
 * If the puck is outside the table polygon, push it back inside and bounce.
 * Never scores — Goal detection is detectGoalScore.
 */
export function containPuck(puck: PuckState, table: TableGeometry, radius: number): number {
    if (pointInPolygon(puck.x, puck.y, table.vertices)) {
        return 0;
    }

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
    if (!pointInPolygon(puck.x, puck.y, table.vertices)) {
        puck.x = table.centerX * 0.15 + puck.x * 0.85;
        puck.y = table.centerY * 0.15 + puck.y * 0.85;
        const toC = Math.hypot(table.centerX - puck.x, table.centerY - puck.y) || 1;
        nx = (table.centerX - puck.x) / toC;
        ny = (table.centerY - puck.y) / toC;
    }

    return reflect(puck, nx, ny);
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
