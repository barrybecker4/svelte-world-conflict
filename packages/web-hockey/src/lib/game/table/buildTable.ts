import { WEB_HOCKEY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { GoalDef, TableGeometry, Vec2, WallSegment } from '#lib/game/entities/gameTypes.js';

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
