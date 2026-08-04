import { normalizeAngle } from 'multiplayer-framework/shared';
import { SNAKE_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { Point, SnakeEntity } from '$lib/game/entities/gameTypes';
import {
    distanceToPolylineSkippingNeck,
    type PolylineDistanceOptions
} from '$lib/game/simulation/geometry';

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
