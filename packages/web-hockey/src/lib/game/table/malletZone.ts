import type { GoalDef, TableGeometry, Vec2, WallSegment } from '#lib/game/entities/gameTypes.js';

/**
 * Keep a disk of `radius` fully inside the convex table polygon
 * (mallet centers cannot sit on/over the sidelines).
 */
function clampInsideTable(x: number, y: number, table: TableGeometry, radius: number): Vec2 {
    let px = x;
    let py = y;
    const verts = table.vertices;
    const n = verts.length;
    if (n < 3) return { x: px, y: py };

    const cx = table.centerX;
    const cy = table.centerY;

    for (let iter = 0; iter < 8; iter++) {
        let moved = false;
        for (let i = 0; i < n; i++) {
            const a = verts[i]!;
            const b = verts[(i + 1) % n]!;
            let ex = b.x - a.x;
            let ey = b.y - a.y;
            const elen = Math.hypot(ex, ey) || 1;
            ex /= elen;
            ey /= elen;
            // Inward normal (toward table center).
            let nx = -ey;
            let ny = ex;
            const mx = (a.x + b.x) / 2;
            const my = (a.y + b.y) / 2;
            if ((cx - mx) * nx + (cy - my) * ny < 0) {
                nx = -nx;
                ny = -ny;
            }
            const dist = (px - a.x) * nx + (py - a.y) * ny;
            if (dist < radius) {
                const push = radius - dist;
                px += nx * push;
                py += ny * push;
                moved = true;
            }
        }
        if (!moved) break;
    }

    return { x: px, y: py };
}

/** Constraint `nx * x + ny * y <= c`. */
interface HalfPlane {
    nx: number;
    ny: number;
    c: number;
}

/** Push constraints a hair inside so float residue never leaves two disks overlapping. */
const ZONE_MARGIN = 1e-4;
const ZONE_PROJECTION_PASSES = 64;

function zoneHalfPlanes(own: GoalDef, others: GoalDef[], table: TableGeometry, radius: number): HalfPlane[] {
    const planes: HalfPlane[] = [];

    for (const other of others) {
        let nx = other.midX - own.midX;
        let ny = other.midY - own.midY;
        const nlen = Math.hypot(nx, ny) || 1;
        nx /= nlen;
        ny /= nlen;
        const mx = (own.midX + other.midX) / 2;
        const my = (own.midY + other.midY) / 2;
        planes.push({ nx, ny, c: nx * mx + ny * my - radius - ZONE_MARGIN });
    }

    // Keep the mallet slightly inside the table (not past its own goal mouth).
    planes.push({
        nx: own.outwardX,
        ny: own.outwardY,
        c: own.outwardX * own.midX + own.outwardY * own.midY - radius - 0.5
    });

    const verts = table.vertices;
    const n = verts.length;
    for (let i = 0; i < n; i++) {
        const a = verts[i]!;
        const b = verts[(i + 1) % n]!;
        const elen = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        let inX = -(b.y - a.y) / elen;
        let inY = (b.x - a.x) / elen;
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        if ((table.centerX - mx) * inX + (table.centerY - my) * inY < 0) {
            inX = -inX;
            inY = -inY;
        }
        // distance from edge >= radius  <=>  -in·p <= -in·a - radius
        planes.push({ nx: -inX, ny: -inY, c: -(inX * a.x + inY * a.y) - radius - ZONE_MARGIN });
    }

    return planes;
}

/**
 * Clamp point into Voronoi cell of goal midpoints for `slotIndex`
 * (points closer to own goal mid than any other active goal mid), keeping the whole mallet disk
 * on its own side of every bisector and fully inside the table. All limits are half-planes, so
 * they are projected together until none is violated; applying them one after another let a
 * sideline push move the disk back across a bisector near table corners.
 */
export function clampToVoronoiZone(
    x: number,
    y: number,
    slotIndex: number,
    table: TableGeometry,
    malletRadius: number
): Vec2 {
    const goals = table.goals;
    const own = goals.find(g => g.slotIndex === slotIndex && !g.sealed);
    if (!own) return clampInsideTable(x, y, table, malletRadius);

    const others = goals.filter(g => g.slotIndex !== slotIndex && !g.sealed);
    const planes = zoneHalfPlanes(own, others, table, malletRadius);

    let px = x;
    let py = y;
    for (let pass = 0; pass < ZONE_PROJECTION_PASSES; pass++) {
        let moved = false;
        for (const plane of planes) {
            const excess = plane.nx * px + plane.ny * py - plane.c;
            if (excess > 0) {
                px -= plane.nx * excess;
                py -= plane.ny * excess;
                moved = true;
            }
        }
        if (!moved) break;
    }
    return { x: px, y: py };
}

/**
 * Clip infinite line `origin + t * dir` to a convex polygon.
 * Returns the [tMin, tMax] interval of the chord, or null if none.
 */
function clipLineToConvexPolygon(
    ox: number,
    oy: number,
    dx: number,
    dy: number,
    verts: Vec2[]
): { tMin: number; tMax: number } | null {
    const ts: number[] = [];
    const n = verts.length;
    for (let i = 0; i < n; i++) {
        const a = verts[i]!;
        const b = verts[(i + 1) % n]!;
        const ex = b.x - a.x;
        const ey = b.y - a.y;
        const den = dx * ey - dy * ex;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((a.x - ox) * ey - (a.y - oy) * ex) / den;
        const u = ((a.x - ox) * dy - (a.y - oy) * dx) / den;
        if (u < -1e-6 || u > 1 + 1e-6) continue;
        ts.push(t);
    }
    if (ts.length < 2) return null;
    ts.sort((a, b) => a - b);
    const tMin = ts[0]!;
    const tMax = ts[ts.length - 1]!;
    if (tMax - tMin < 1e-3) return null;
    return { tMin, tMax };
}

/**
 * Mallet movement zone boundaries: Voronoi edges between unsealed Goal mids,
 * clipped to the table. Shared edges between adjacent seats only.
 */
export function malletZoneBoundarySegments(goals: GoalDef[], vertices: Vec2[]): WallSegment[] {
    const sites = goals.filter(g => !g.sealed);
    if (sites.length < 2 || vertices.length < 3) return [];

    const segments: WallSegment[] = [];
    for (let i = 0; i < sites.length; i++) {
        for (let j = i + 1; j < sites.length; j++) {
            const a = sites[i]!;
            const b = sites[j]!;
            let nx = b.midX - a.midX;
            let ny = b.midY - a.midY;
            const nlen = Math.hypot(nx, ny) || 1;
            nx /= nlen;
            ny /= nlen;
            // Bisector direction (perpendicular to A→B).
            const dx = -ny;
            const dy = nx;
            const mx = (a.midX + b.midX) / 2;
            const my = (a.midY + b.midY) / 2;

            const chord = clipLineToConvexPolygon(mx, my, dx, dy, vertices);
            if (!chord) continue;
            let tMin = chord.tMin;
            let tMax = chord.tMax;

            // Keep only the portion closer to A/B than any other site.
            for (const c of sites) {
                if (c === a || c === b) continue;
                const dCx = c.midX - a.midX;
                const dCy = c.midY - a.midY;
                const rhs =
                    c.midX * c.midX + c.midY * c.midY - (a.midX * a.midX + a.midY * a.midY) - 2 * (mx * dCx + my * dCy);
                const coeff = 2 * (dx * dCx + dy * dCy);
                if (Math.abs(coeff) < 1e-9) {
                    if (rhs < -1e-6) {
                        tMin = Infinity;
                        break;
                    }
                    continue;
                }
                const bound = rhs / coeff;
                if (coeff > 0) tMax = Math.min(tMax, bound);
                else tMin = Math.max(tMin, bound);
            }

            if (!(tMin < tMax - 1e-3)) continue;
            segments.push({
                ax: mx + tMin * dx,
                ay: my + tMin * dy,
                bx: mx + tMax * dx,
                by: my + tMax * dy
            });
        }
    }
    return segments;
}
