import { normalizeAngle } from 'multiplayer-framework/shared';
import { SNAKE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { Point, SnakeEntity } from '#lib/game/entities/gameTypes.js';
import {
    dist,
    distanceToPolylineSkippingNeck,
    isPathBreak,
    pointDistance,
    type PolylineDistanceOptions
} from '#lib/game/simulation/geometry.js';

export function angleDiff(from: number, to: number): number {
    return normalizeAngle(to - from);
}

export function wallClearanceAtPoint(
    point: Point,
    w: number,
    h: number,
    wrap: boolean,
    margin: number
): number {
    if (wrap) return Infinity;
    const toWall = Math.min(
        point.x - margin,
        w - margin - point.x,
        point.y - margin,
        h - margin - point.y
    );
    return Math.max(0, toWall);
}

export function bodyClearance(
    point: Point,
    own: SnakeEntity,
    others: SnakeEntity[],
    thickness: number,
    wrapOpts?: PolylineDistanceOptions
): number {
    const neckSkip = SNAKE_CONSTANTS.NECK_GRACE_WIDTHS * thickness;
    let best = Infinity;

    const ownDist = distanceToPolylineSkippingNeck(point, own.path, neckSkip, wrapOpts);
    best = Math.min(best, ownDist);

    for (const other of others) {
        if (!other.alive || other.slotIndex === own.slotIndex) continue;
        const d = distanceToPolylineSkippingNeck(point, other.path, thickness, wrapOpts);
        best = Math.min(best, d);
    }

    return best;
}

/** Min distance to other living snakes' bodies only (no own trail). */
export function othersBodyClearance(
    point: Point,
    own: SnakeEntity,
    others: SnakeEntity[],
    thickness: number,
    wrapOpts?: PolylineDistanceOptions
): number {
    let best = Infinity;
    for (const other of others) {
        if (!other.alive || other.slotIndex === own.slotIndex) continue;
        const d = distanceToPolylineSkippingNeck(point, other.path, thickness, wrapOpts);
        best = Math.min(best, d);
    }
    return best;
}

/**
 * Min distance to other living heads. Uses `ghostHeads[i]` when provided (parallel to
 * `others`); otherwise each other's current path head. No tip skip — head-on lethal.
 */
export function headClearance(
    point: Point,
    own: SnakeEntity,
    others: SnakeEntity[],
    wrap: boolean,
    w: number,
    h: number,
    ghostHeads?: Point[]
): number {
    let best = Infinity;
    for (let i = 0; i < others.length; i++) {
        const other = others[i]!;
        if (!other.alive || other.slotIndex === own.slotIndex) continue;
        const head = ghostHeads?.[i] ?? other.path[0];
        if (!head) continue;
        best = Math.min(best, pointDistance(point, head, wrap, w, h));
    }
    return best;
}

/** Reward headings that point away from the nearest wall when close to an edge. */
export function wallAwayBonus(
    x: number,
    y: number,
    heading: number,
    w: number,
    h: number,
    wrap: boolean,
    thickness: number
): number {
    if (wrap) return 0;
    const distL = x;
    const distR = w - x;
    const distB = y;
    const distT = h - y;
    const minDist = Math.min(distL, distR, distB, distT);
    if (minDist > thickness * 8) return 0;

    let nx = 0;
    let ny = 0;
    if (minDist === distL) nx = 1;
    else if (minDist === distR) nx = -1;
    else if (minDist === distB) ny = 1;
    else ny = -1;

    const away = Math.cos(heading) * nx + Math.sin(heading) * ny;
    return away * thickness * 5;
}

function closestOnSegment(
    p: Point,
    a: Point,
    b: Point
): { dx: number; dy: number; d: number } {
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const apx = p.x - a.x;
    const apy = p.y - a.y;
    const abLenSq = abx * abx + aby * aby;
    let t = abLenSq === 0 ? 0 : (apx * abx + apy * aby) / abLenSq;
    t = Math.max(0, Math.min(1, t));
    const cx = a.x + abx * t;
    const cy = a.y + aby * t;
    const dx = p.x - cx;
    const dy = p.y - cy;
    return { dx, dy, d: Math.hypot(dx, dy) };
}

function closestOnSegmentToroidal(
    p: Point,
    a: Point,
    b: Point,
    width: number,
    height: number
): { dx: number; dy: number; d: number } {
    let best = { dx: 0, dy: 0, d: Infinity };
    for (const ox of [-width, 0, width]) {
        for (const oy of [-height, 0, height]) {
            const hit = closestOnSegment(
                p,
                { x: a.x + ox, y: a.y + oy },
                { x: b.x + ox, y: b.y + oy }
            );
            if (hit.d < best.d) best = hit;
        }
    }
    return best;
}

/** Nearest living other-snake body vector from that body toward `point` (skip head tip). */
function nearestOtherBodyAway(
    point: Point,
    own: SnakeEntity,
    others: SnakeEntity[],
    thickness: number,
    wrapOpts?: PolylineDistanceOptions
): { dx: number; dy: number; d: number } | null {
    const wrapW = wrapOpts?.wrapWidth;
    const wrapH = wrapOpts?.wrapHeight;
    const toroidal = wrapW != null && wrapH != null && wrapW > 0 && wrapH > 0;
    let best: { dx: number; dy: number; d: number } | null = null;

    for (const other of others) {
        if (!other.alive || other.slotIndex === own.slotIndex) continue;
        const path = other.path;
        if (path.length < 2) continue;

        let skipped = 0;
        for (let i = 0; i < path.length - 1; i++) {
            const a = path[i]!;
            const b = path[i + 1]!;
            if (isPathBreak(a) || isPathBreak(b)) continue;

            const segLen = dist(a, b);
            if (skipped + segLen <= thickness) {
                skipped += segLen;
                continue;
            }

            let start = a;
            if (skipped < thickness) {
                const t = (thickness - skipped) / segLen;
                start = {
                    x: a.x + (b.x - a.x) * t,
                    y: a.y + (b.y - a.y) * t
                };
                skipped = thickness;
            }

            const hit = toroidal
                ? closestOnSegmentToroidal(point, start, b, wrapW, wrapH)
                : closestOnSegment(point, start, b);
            if (!best || hit.d < best.d) best = hit;
            skipped += segLen;
        }
    }

    return best;
}

/** Reward headings that point away from the nearest other snake when close. */
export function bodyAwayBonus(
    point: Point,
    heading: number,
    own: SnakeEntity,
    others: SnakeEntity[],
    thickness: number,
    wrapOpts?: PolylineDistanceOptions
): number {
    const nearest = nearestOtherBodyAway(point, own, others, thickness, wrapOpts);
    if (!nearest || nearest.d > thickness * 8 || nearest.d < 1e-9) return 0;

    const nx = nearest.dx / nearest.d;
    const ny = nearest.dy / nearest.d;
    const away = Math.cos(heading) * nx + Math.sin(heading) * ny;
    return away * thickness * 5;
}
