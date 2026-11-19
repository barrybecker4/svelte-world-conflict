import type { Point } from '#lib/game/entities/gameTypes.js';

export function dist(a: Point, b: Point): number {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return Math.hypot(dx, dy);
}

/**
 * Sentinel between polyline pieces after a toroidal wrap.
 * Must survive JSON (NaN/Infinity become null) — use a coordinate far outside any arena.
 */
const PATH_BREAK_COORD = -1e9;

export function createPathBreak(): Point {
    return { x: PATH_BREAK_COORD, y: PATH_BREAK_COORD };
}

export function isPathBreak(p: Point): boolean {
    return p.x <= PATH_BREAK_COORD / 2 && p.y <= PATH_BREAK_COORD / 2;
}

export function polylineLength(path: Point[]): number {
    let total = 0;
    for (let i = 0; i < path.length - 1; i++) {
        const a = path[i]!;
        const b = path[i + 1]!;
        if (isPathBreak(a) || isPathBreak(b)) continue;
        total += dist(a, b);
    }
    return total;
}

function dropTrailingBreaks(path: Point[]): void {
    while (path.length > 0 && isPathBreak(path[path.length - 1]!)) {
        path.pop();
    }
}

/** Trim from the tail so polyline length <= targetLength. Mutates path. */
export function trimPolylineToLength(path: Point[], targetLength: number): void {
    dropTrailingBreaks(path);
    if (path.length < 2) return;
    if (targetLength <= 0) {
        path.length = 1;
        return;
    }

    let total = polylineLength(path);
    while (path.length > 2 && total > targetLength) {
        const last = path[path.length - 1]!;
        const prev = path[path.length - 2]!;

        if (isPathBreak(last) || isPathBreak(prev)) {
            path.pop();
            dropTrailingBreaks(path);
            total = polylineLength(path);
            continue;
        }

        const seg = dist(prev, last);
        if (total - seg >= targetLength) {
            path.pop();
            total -= seg;
            dropTrailingBreaks(path);
            continue;
        }
        const keep = targetLength - (total - seg);
        const t = keep / seg;
        path[path.length - 1] = {
            x: prev.x + (last.x - prev.x) * t,
            y: prev.y + (last.y - prev.y) * t
        };
        return;
    }

    // Head + break (+ …) with no measurable length — keep head only if needed.
    while (path.length > 1 && isPathBreak(path[1]!)) {
        path.splice(1, 1);
    }
}

export function wrapPoint(p: Point, width: number, height: number): Point {
    let x = p.x % width;
    let y = p.y % height;
    if (x < 0) x += width;
    if (y < 0) y += height;
    return { x, y };
}

/** Distance from point to segment AB. */
export function pointToSegmentDistance(p: Point, a: Point, b: Point): number {
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const apx = p.x - a.x;
    const apy = p.y - a.y;
    const abLenSq = abx * abx + aby * aby;
    if (abLenSq === 0) return Math.hypot(apx, apy);
    let t = (apx * abx + apy * aby) / abLenSq;
    t = Math.max(0, Math.min(1, t));
    const cx = a.x + abx * t;
    const cy = a.y + aby * t;
    return Math.hypot(p.x - cx, p.y - cy);
}

function pointToSegmentDistanceToroidal(
    p: Point,
    a: Point,
    b: Point,
    width: number,
    height: number
): number {
    let min = Infinity;
    for (const ox of [-width, 0, width]) {
        for (const oy of [-height, 0, height]) {
            min = Math.min(
                min,
                pointToSegmentDistance(
                    p,
                    { x: a.x + ox, y: a.y + oy },
                    { x: b.x + ox, y: b.y + oy }
                )
            );
        }
    }
    return min;
}

export function toroidalDistance(
    a: Point,
    b: Point,
    width: number,
    height: number
): number {
    let dx = Math.abs(a.x - b.x);
    let dy = Math.abs(a.y - b.y);
    if (dx > width / 2) dx = width - dx;
    if (dy > height / 2) dy = height - dy;
    return Math.hypot(dx, dy);
}

/** Euclidean or toroidal distance between two points. */
export function pointDistance(
    a: Point,
    b: Point,
    wrap: boolean,
    width: number,
    height: number
): number {
    if (wrap) return toroidalDistance(a, b, width, height);
    return dist(a, b);
}

/** Midpoint between heads; wraps the shorter toroidal path when wrap is on. */
export function pointMidpoint(
    a: Point,
    b: Point,
    wrap: boolean,
    width: number,
    height: number
): Point {
    if (!wrap) {
        return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    }
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    if (dx > width / 2) dx -= width;
    else if (dx < -width / 2) dx += width;
    if (dy > height / 2) dy -= height;
    else if (dy < -height / 2) dy += height;
    return wrapPoint({ x: a.x + dx / 2, y: a.y + dy / 2 }, width, height);
}

export interface PolylineDistanceOptions {
    wrapWidth?: number;
    wrapHeight?: number;
}

/** Min distance from point to polyline, skipping the first `skipDistance` along the path from the head. */
export function distanceToPolylineSkippingNeck(
    point: Point,
    path: Point[],
    skipDistance: number,
    opts?: PolylineDistanceOptions
): number {
    if (path.length < 2) return Infinity;

    const wrapW = opts?.wrapWidth;
    const wrapH = opts?.wrapHeight;
    const toroidal = wrapW != null && wrapH != null && wrapW > 0 && wrapH > 0;

    let skipped = 0;
    let min = Infinity;

    for (let i = 0; i < path.length - 1; i++) {
        const a = path[i]!;
        const b = path[i + 1]!;
        if (isPathBreak(a) || isPathBreak(b)) continue;

        const segLen = dist(a, b);

        if (skipped + segLen <= skipDistance) {
            skipped += segLen;
            continue;
        }

        let start = a;
        if (skipped < skipDistance) {
            const t = (skipDistance - skipped) / segLen;
            start = {
                x: a.x + (b.x - a.x) * t,
                y: a.y + (b.y - a.y) * t
            };
            skipped = skipDistance;
        }

        const d = toroidal
            ? pointToSegmentDistanceToroidal(point, start, b, wrapW, wrapH)
            : pointToSegmentDistance(point, start, b);
        min = Math.min(min, d);
        skipped += segLen;
    }

    return min;
}
