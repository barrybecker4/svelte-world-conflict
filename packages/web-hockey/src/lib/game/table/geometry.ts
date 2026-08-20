import { WEB_HOCKEY_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { GoalDef, TableGeometry, Vec2, WallSegment } from '$lib/game/entities/gameTypes';

function dist(ax: number, ay: number, bx: number, by: number): number {
    return Math.hypot(bx - ax, by - ay);
}

function regularPolygonVertices(sides: number, radius: number, cx: number, cy: number): Vec2[] {
    const verts: Vec2[] = [];
    // Flat-top-ish: first edge centered on +Y (bottom in screen Y-down after rotate — world +Y down for canvas)
    // Place vertex 0 so edge midpoints align with player goals.
    // Goal on edge i is midpoint of verts[i]→verts[(i+1)%n], outward from center.
    const startAngle = -Math.PI / 2 - Math.PI / sides;
    for (let i = 0; i < sides; i++) {
        const a = startAngle + (i * 2 * Math.PI) / sides;
        verts.push({ x: cx + radius * Math.cos(a), y: cy + radius * Math.sin(a) });
    }
    return verts;
}

function rectangleVertices(width: number, height: number, cx: number, cy: number): Vec2[] {
    const hw = width / 2;
    const hh = height / 2;
    // Edges: 0 bottom (+Y), 1 right, 2 top (−Y), 3 left
    return [
        { x: cx - hw, y: cy + hh },
        { x: cx + hw, y: cy + hh },
        { x: cx + hw, y: cy - hh },
        { x: cx - hw, y: cy - hh }
    ];
}

function edgeMid(a: Vec2, b: Vec2): Vec2 {
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function buildGoalsAndWalls(
    verts: Vec2[],
    seatCount: number,
    goalEdges: number[],
    cx: number,
    cy: number
): { walls: WallSegment[]; goals: GoalDef[] } {
    const walls: WallSegment[] = [];
    const goals: GoalDef[] = [];
    const n = verts.length;
    const frac = WEB_HOCKEY_CONSTANTS.GOAL_FRACTION;

    for (let i = 0; i < n; i++) {
        const a = verts[i]!;
        const b = verts[(i + 1) % n]!;
        const goalSlot = goalEdges.indexOf(i);
        if (goalSlot < 0 || goalSlot >= seatCount) {
            walls.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y });
            continue;
        }

        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const ex = b.x - a.x;
        const ey = b.y - a.y;
        const elen = Math.hypot(ex, ey) || 1;
        const ux = ex / elen;
        const uy = ey / elen;
        const halfGap = (elen * frac) / 2;
        const g1 = { x: mx - ux * halfGap, y: my - uy * halfGap };
        const g2 = { x: mx + ux * halfGap, y: my + uy * halfGap };

        walls.push({ ax: a.x, ay: a.y, bx: g1.x, by: g1.y });
        walls.push({ ax: g2.x, ay: g2.y, bx: b.x, by: b.y });

        let ox = mx - cx;
        let oy = my - cy;
        const olen = Math.hypot(ox, oy) || 1;
        ox /= olen;
        oy /= olen;

        goals.push({
            slotIndex: goalSlot,
            ax: g1.x,
            ay: g1.y,
            bx: g2.x,
            by: g2.y,
            midX: mx,
            midY: my,
            outwardX: ox,
            outwardY: oy,
            sealed: false
        });
    }

    return { walls, goals };
}

/**
 * Build table for seatCount players.
 * 2 → portrait rectangle (goals on short top/bottom ends; your goal at bottom after view rotate)
 * 3/6 → hexagon, 4 → square, 5 → pentagon (one goal per edge).
 */
export function buildTable(seatCount: number): TableGeometry {
    const cx = 0;
    const cy = 0;
    const r = WEB_HOCKEY_CONSTANTS.TABLE_RADIUS;

    let verts: Vec2[];
    let goalEdges: number[];
    let width: number;
    let height: number;

    if (seatCount === 2) {
        const w = WEB_HOCKEY_CONSTANTS.RECT_WIDTH;
        const h = WEB_HOCKEY_CONSTANTS.RECT_HEIGHT;
        verts = rectangleVertices(w, h, cx, cy);
        // Goals on short ends: bottom (0) = seat 0, top (2) = seat 1
        goalEdges = [0, 2];
        width = w;
        height = h;
    } else if (seatCount === 4) {
        const s = r * 1.6;
        verts = rectangleVertices(s, s, cx, cy);
        goalEdges = [0, 1, 2, 3];
        width = s;
        height = s;
    } else if (seatCount === 3 || seatCount === 6) {
        // Both 3p and 6p use a hexagon; 3p places goals on every other edge.
        verts = regularPolygonVertices(6, r, cx, cy);
        goalEdges = seatCount === 6 ? [0, 1, 2, 3, 4, 5] : [0, 2, 4];
        const pad = r * 2.2;
        width = pad;
        height = pad;
    } else {
        // 5 → pentagon
        verts = regularPolygonVertices(5, r, cx, cy);
        goalEdges = [0, 1, 2, 3, 4];
        const pad = r * 2.2;
        width = pad;
        height = pad;
    }

    const { walls, goals } = buildGoalsAndWalls(verts, seatCount, goalEdges, cx, cy);

    return {
        vertices: verts,
        walls,
        goals,
        centerX: cx,
        centerY: cy,
        width,
        height
    };
}

/** Home position for a mallet: inset from goal mid toward center. */
export function malletHomePosition(
    table: TableGeometry,
    slotIndex: number,
    malletRadius: number
): Vec2 {
    const goal = table.goals.find(g => g.slotIndex === slotIndex);
    if (!goal) return { x: table.centerX, y: table.centerY };
    const inset = malletRadius * 2.2;
    return {
        x: goal.midX - goal.outwardX * inset,
        y: goal.midY - goal.outwardY * inset
    };
}

/**
 * Clamp point into Voronoi cell of goal midpoints for `slotIndex`
 * (points closer to own goal mid than any other active goal mid),
 * and keep the mallet disk fully inside the table.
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

    let px = x;
    let py = y;
    const others = goals.filter(g => g.slotIndex !== slotIndex && !g.sealed);

    for (let iter = 0; iter < 12; iter++) {
        let moved = false;
        for (const other of others) {
            let nx = other.midX - own.midX;
            let ny = other.midY - own.midY;
            const nlen = Math.hypot(nx, ny) || 1;
            nx /= nlen;
            ny /= nlen;
            const mx = (own.midX + other.midX) / 2;
            const my = (own.midY + other.midY) / 2;
            // Positive = toward other (wrong side)
            const excess = (px - mx) * nx + (py - my) * ny;
            if (excess > 0) {
                px -= nx * excess;
                py -= ny * excess;
                moved = true;
            }
        }
        if (!moved) break;
    }

    // Keep mallet slightly inside the table (not past own goal mouth)
    const outward = (px - own.midX) * own.outwardX + (py - own.midY) * own.outwardY;
    if (outward > -malletRadius) {
        const push = -malletRadius - 0.5 - outward;
        px += own.outwardX * push;
        py += own.outwardY * push;
        // Re-apply bisectors once after inset
        for (const other of others) {
            let nx = other.midX - own.midX;
            let ny = other.midY - own.midY;
            const nlen = Math.hypot(nx, ny) || 1;
            nx /= nlen;
            ny /= nlen;
            const mx = (own.midX + other.midX) / 2;
            const my = (own.midY + other.midY) / 2;
            const excess = (px - mx) * nx + (py - my) * ny;
            if (excess > 0) {
                px -= nx * excess;
                py -= ny * excess;
            }
        }
    }

    return clampInsideTable(px, py, table, malletRadius);
}

/**
 * Keep a disk of `radius` fully inside the convex table polygon
 * (mallet centers cannot sit on/over the sidelines).
 */
export function clampInsideTable(
    x: number,
    y: number,
    table: TableGeometry,
    radius: number
): Vec2 {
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
export function malletZoneBoundarySegments(
    goals: GoalDef[],
    vertices: Vec2[]
): WallSegment[] {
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
                    c.midX * c.midX +
                    c.midY * c.midY -
                    (a.midX * a.midX + a.midY * a.midY) -
                    2 * (mx * dCx + my * dCy);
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

/** Rotation (radians) so this player's goal faces screen-bottom (+Y in canvas). */
export function viewRotationForSlot(table: TableGeometry, slotIndex: number): number {
    const goal = table.goals.find(g => g.slotIndex === slotIndex);
    if (!goal) return 0;
    // Canvas Y increases downward. "Goal at bottom" ⇒ outward aligns with +Y.
    const current = Math.atan2(goal.outwardY, goal.outwardX);
    const desired = Math.PI / 2; // +Y
    return desired - current;
}

/** Axis-aligned size of the table after view rotation (for canvas fit). */
export function viewFitSize(table: TableGeometry, viewSlot: number): { width: number; height: number } {
    const rot = viewRotationForSlot(table, viewSlot);
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const v of table.vertices) {
        const x = v.x - table.centerX;
        const y = v.y - table.centerY;
        const rx = x * c - y * s;
        const ry = x * s + y * c;
        minX = Math.min(minX, rx);
        maxX = Math.max(maxX, rx);
        minY = Math.min(minY, ry);
        maxY = Math.max(maxY, ry);
    }
    return {
        width: Math.max(1, maxX - minX),
        height: Math.max(1, maxY - minY)
    };
}

export function edgeLength(a: Vec2, b: Vec2): number {
    return dist(a.x, a.y, b.x, b.y);
}
