import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { BulletState, TankState, WallSegment } from '$lib/game/entities/gameTypes';

export interface Rect {
    x: number;
    y: number;
    width: number;
    height: number;
}

export function circleRectCollision(
    cx: number,
    cy: number,
    radius: number,
    rect: Rect
): boolean {
    const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.width));
    const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.height));
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy < radius * radius;
}

/** Bullet-wall checks use <= so grazing contacts at exactly bullet radius register. */
export function bulletCircleRectCollision(
    cx: number,
    cy: number,
    radius: number,
    rect: Rect
): boolean {
    const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.width));
    const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.height));
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy <= radius * radius;
}

export function circleCircleCollision(
    x1: number,
    y1: number,
    r1: number,
    x2: number,
    y2: number,
    r2: number
): boolean {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = r1 + r2;
    return dx * dx + dy * dy <= dist * dist;
}

/**
 * Liang-Barsky segment vs axis-aligned box. The box is expanded by `radius` so
 * this tests swept circle movement from (x0,y0) to (x1,y1).
 */
export function sweptCircleRectCollision(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    radius: number,
    rect: Rect
): boolean {
    const minX = rect.x - radius;
    const minY = rect.y - radius;
    const maxX = rect.x + rect.width + radius;
    const maxY = rect.y + rect.height + radius;

    const dx = x1 - x0;
    const dy = y1 - y0;
    let t0 = 0;
    let t1 = 1;

    const clip = (p: number, q: number): boolean => {
        if (p === 0) return q >= 0;
        const r = q / p;
        if (p < 0) {
            if (r > t1) return false;
            if (r > t0) t0 = r;
        } else {
            if (r < t0) return false;
            if (r < t1) t1 = r;
        }
        return true;
    };

    if (!clip(-dx, x0 - minX)) return false;
    if (!clip(dx, maxX - x0)) return false;
    if (!clip(-dy, y0 - minY)) return false;
    if (!clip(dy, maxY - y0)) return false;

    return t0 <= t1;
}

/** Entry parameter t in [0, 1] for swept circle vs rect, or null if no hit. */
export function sweptCircleRectEntryTime(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    radius: number,
    rect: Rect
): number | null {
    const minX = rect.x - radius;
    const minY = rect.y - radius;
    const maxX = rect.x + rect.width + radius;
    const maxY = rect.y + rect.height + radius;

    const dx = x1 - x0;
    const dy = y1 - y0;
    let t0 = 0;
    let t1 = 1;

    const clip = (p: number, q: number): boolean => {
        if (p === 0) return q >= 0;
        const entry = q / p;
        if (p < 0) {
            if (entry > t1) return false;
            if (entry > t0) t0 = entry;
        } else {
            if (entry < t0) return false;
            if (entry < t1) t1 = entry;
        }
        return true;
    };

    if (!clip(-dx, x0 - minX)) return null;
    if (!clip(dx, maxX - x0)) return null;
    if (!clip(-dy, y0 - minY)) return null;
    if (!clip(dy, maxY - y0)) return null;

    if (t0 > t1 || t1 < 0 || t0 > 1) return null;
    return Math.max(0, t0);
}

/** Closest distance from segment (x0,y0)-(x1,y1) to point (cx,cy). */
function segmentPointDistanceSq(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    cx: number,
    cy: number
): number {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) {
        const ox = cx - x0;
        const oy = cy - y0;
        return ox * ox + oy * oy;
    }
    const t = Math.max(0, Math.min(1, ((cx - x0) * dx + (cy - y0) * dy) / lenSq));
    const px = x0 + t * dx;
    const py = y0 + t * dy;
    const ox = cx - px;
    const oy = cy - py;
    return ox * ox + oy * oy;
}

export function sweptCircleCircleCollision(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    radius: number,
    cx: number,
    cy: number,
    otherRadius: number
): boolean {
    const combined = radius + otherRadius;
    return segmentPointDistanceSq(x0, y0, x1, y1, cx, cy) <= combined * combined;
}

export function resolveTankWallCollision(
    tank: TankState,
    wall: WallSegment,
    arenaWidth: number,
    arenaHeight: number
): void {
    if (wall.destroyed) return;

    const r = TANK_BATTLE_CONSTANTS.TANK_RADIUS;
    const rect = { x: wall.x, y: wall.y, width: wall.width, height: wall.height };

    if (!circleRectCollision(tank.x, tank.y, r, rect)) return;

    const tankCenterX = tank.x;
    const tankCenterY = tank.y;

    const overlapLeft = tankCenterX + r - wall.x;
    const overlapRight = wall.x + wall.width - (tankCenterX - r);
    const overlapTop = tankCenterY + r - wall.y;
    const overlapBottom = wall.y + wall.height - (tankCenterY - r);

    const minOverlap = Math.min(overlapLeft, overlapRight, overlapTop, overlapBottom);

    if (minOverlap === overlapLeft) {
        tank.x = wall.x - r;
    } else if (minOverlap === overlapRight) {
        tank.x = wall.x + wall.width + r;
    } else if (minOverlap === overlapTop) {
        tank.y = wall.y - r;
    } else {
        tank.y = wall.y + wall.height + r;
    }

    tank.vx = 0;
    tank.vy = 0;

    clampTankToArena(tank, arenaWidth, arenaHeight);
}

export function resolveTankTankCollision(tank: TankState, other: TankState): void {
    if (!tank.alive || !other.alive || tank.slotIndex === other.slotIndex) return;

    const separation = tankTankSeparation(tank, other);
    if (!separation) return;

    tank.x += separation.dx * separation.overlap;
    tank.y += separation.dy * separation.overlap;
    tank.vx = 0;
    tank.vy = 0;
}

export function tankOverlapsWall(tank: TankState, wall: WallSegment): boolean {
    if (wall.destroyed) return false;
    const r = TANK_BATTLE_CONSTANTS.TANK_RADIUS;
    return circleRectCollision(tank.x, tank.y, r, {
        x: wall.x,
        y: wall.y,
        width: wall.width,
        height: wall.height
    });
}

export function resolveTankSpawnPositions(
    tanks: TankState[],
    walls: WallSegment[],
    arenaWidth: number,
    arenaHeight: number
): void {
    const activeWalls = walls.filter(w => !w.destroyed);
    const aliveTanks = tanks.filter(t => t.alive);

    for (let iter = 0; iter < 8; iter++) {
        let moved = false;

        for (const tank of aliveTanks) {
            for (const wall of activeWalls) {
                const beforeX = tank.x;
                const beforeY = tank.y;
                resolveTankWallCollision(tank, wall, arenaWidth, arenaHeight);
                if (tank.x !== beforeX || tank.y !== beforeY) {
                    moved = true;
                }
            }
            const beforeClampX = tank.x;
            const beforeClampY = tank.y;
            clampTankToArena(tank, arenaWidth, arenaHeight);
            if (tank.x !== beforeClampX || tank.y !== beforeClampY) {
                moved = true;
            }
        }

        for (let i = 0; i < aliveTanks.length; i++) {
            for (let j = i + 1; j < aliveTanks.length; j++) {
                const a = aliveTanks[i]!;
                const b = aliveTanks[j]!;
                const beforeAX = a.x;
                const beforeAY = a.y;
                const beforeBX = b.x;
                const beforeBY = b.y;
                separateTankPair(a, b);
                if (a.x !== beforeAX || a.y !== beforeAY || b.x !== beforeBX || b.y !== beforeBY) {
                    moved = true;
                }
            }
        }

        if (!moved) break;
    }
}

export function separateTankPair(a: TankState, b: TankState): void {
    if (!a.alive || !b.alive) return;

    const separation = tankTankSeparation(a, b);
    if (!separation) return;

    const half = separation.overlap / 2;
    a.x += separation.dx * half;
    a.y += separation.dy * half;
    b.x -= separation.dx * half;
    b.y -= separation.dy * half;
    a.vx = 0;
    a.vy = 0;
    b.vx = 0;
    b.vy = 0;
}

function tankTankSeparation(
    tank: TankState,
    other: TankState
): { dx: number; dy: number; overlap: number } | null {
    const r = TANK_BATTLE_CONSTANTS.TANK_RADIUS;
    let dx = tank.x - other.x;
    let dy = tank.y - other.y;
    const minDist = r * 2;
    const minDistSq = minDist * minDist;
    const distSq = dx * dx + dy * dy;

    if (distSq >= minDistSq) return null;

    if (distSq === 0) {
        const angle = ((tank.slotIndex - other.slotIndex) * Math.PI) / 3;
        dx = Math.cos(angle);
        dy = Math.sin(angle);
        return { dx, dy, overlap: minDist };
    }

    const dist = Math.sqrt(distSq);
    return { dx: dx / dist, dy: dy / dist, overlap: minDist - dist };
}

export function clampTankToArena(tank: TankState, arenaWidth: number, arenaHeight: number): void {
    const r = TANK_BATTLE_CONSTANTS.TANK_RADIUS;

    if (tank.x - r < 0) {
        tank.x = r;
        tank.vx = 0;
    }
    if (tank.x + r > arenaWidth) {
        tank.x = arenaWidth - r;
        tank.vx = 0;
    }
    if (tank.y - r < 0) {
        tank.y = r;
        tank.vy = 0;
    }
    if (tank.y + r > arenaHeight) {
        tank.y = arenaHeight - r;
        tank.vy = 0;
    }
}

export function bulletHitsWall(
    bullet: BulletState,
    wall: WallSegment,
    prevX = bullet.x - bullet.vx,
    prevY = bullet.y - bullet.vy
): boolean {
    if (wall.destroyed) return false;
    const r = TANK_BATTLE_CONSTANTS.BULLET_RADIUS;
    const rect = { x: wall.x, y: wall.y, width: wall.width, height: wall.height };

    if (bulletCircleRectCollision(bullet.x, bullet.y, r, rect)) return true;

    return sweptCircleRectEntryTime(prevX, prevY, bullet.x, bullet.y, r, rect) !== null;
}

export function bulletHitsTank(
    bullet: BulletState,
    tank: TankState,
    prevX = bullet.x - bullet.vx,
    prevY = bullet.y - bullet.vy
): boolean {
    if (!tank.alive) return false;
    const r = TANK_BATTLE_CONSTANTS.BULLET_RADIUS;
    const tankR = TANK_BATTLE_CONSTANTS.TANK_RADIUS;

    if (circleCircleCollision(bullet.x, bullet.y, r, tank.x, tank.y, tankR)) return true;

    return sweptCircleCircleCollision(prevX, prevY, bullet.x, bullet.y, r, tank.x, tank.y, tankR);
}

type BoundarySide = 'left' | 'right' | 'top' | 'bottom';

export function circleInsideArena(
    x: number,
    y: number,
    r: number,
    arenaWidth: number,
    arenaHeight: number
): boolean {
    return x - r >= 0 && x + r <= arenaWidth && y - r >= 0 && y + r <= arenaHeight;
}

function segmentBoundaryEntry(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    r: number,
    arenaWidth: number,
    arenaHeight: number
): { t: number; side: BoundarySide } | null {
    if (!circleInsideArena(x0, y0, r, arenaWidth, arenaHeight)) return null;

    const dx = x1 - x0;
    const dy = y1 - y0;
    let best: { t: number; side: BoundarySide } | null = null;

    const consider = (t: number, side: BoundarySide) => {
        if (t <= 1e-9 || t > 1 + 1e-9) return;
        const clamped = Math.min(1, t);
        if (!best || clamped < best.t) {
            best = { t: clamped, side };
        }
    };

    if (dx < 0 && x0 - r >= 0 && x1 - r < 0) consider((r - x0) / dx, 'left');
    if (dx > 0 && x0 + r <= arenaWidth && x1 + r > arenaWidth) {
        consider((arenaWidth - r - x0) / dx, 'right');
    }
    if (dy < 0 && y0 - r >= 0 && y1 - r < 0) consider((r - y0) / dy, 'top');
    if (dy > 0 && y0 + r <= arenaHeight && y1 + r > arenaHeight) {
        consider((arenaHeight - r - y0) / dy, 'bottom');
    }

    return best;
}

function snapBulletToBoundary(
    x: number,
    y: number,
    side: BoundarySide,
    r: number,
    arenaWidth: number,
    arenaHeight: number
): { x: number; y: number } {
    switch (side) {
        case 'left':
            return { x: r, y };
        case 'right':
            return { x: arenaWidth - r, y };
        case 'top':
            return { x, y: r };
        case 'bottom':
            return { x, y: arenaHeight - r };
    }
}

function reflectVelocityAtBoundary(
    vx: number,
    vy: number,
    side: BoundarySide
): { vx: number; vy: number } {
    switch (side) {
        case 'left':
        case 'right':
            return { vx: side === 'left' ? Math.abs(vx) : -Math.abs(vx), vy };
        case 'top':
        case 'bottom':
            return { vx, vy: side === 'top' ? Math.abs(vy) : -Math.abs(vy) };
    }
}

function earliestWallHit(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    r: number,
    activeWalls: WallSegment[]
): { wall: WallSegment; t: number } | null {
    let best: { wall: WallSegment; t: number } | null = null;

    for (const wall of activeWalls) {
        if (wall.destroyed) continue;
        const t = sweptCircleRectEntryTime(x0, y0, x1, y1, r, wall);
        if (t === null) continue;
        if (!best || t < best.t) {
            best = { wall, t };
        }
    }

    return best;
}

/** Advance a bullet one tick with sub-segment wall and boundary resolution. */
export function advanceBulletWithCollisions(
    bullet: BulletState,
    activeWalls: WallSegment[],
    arenaWidth: number,
    arenaHeight: number
): { hitWall?: WallSegment } {
    const r = TANK_BATTLE_CONSTANTS.BULLET_RADIUS;
    let vx = bullet.vx;
    let vy = bullet.vy;
    let currentSpeed = Math.hypot(vx, vy);
    if (currentSpeed === 0) return {};

    const stepLen = r / 2;
    let remaining = currentSpeed;
    let x = bullet.x;
    let y = bullet.y;

    while (remaining > 1e-9) {
        if (!circleInsideArena(x, y, r, arenaWidth, arenaHeight)) {
            const snapped = { ...bullet, x, y, vx, vy };
            reflectBulletOffBoundary(snapped, arenaWidth, arenaHeight);
            x = snapped.x;
            y = snapped.y;
            vx = snapped.vx;
            vy = snapped.vy;
            currentSpeed = Math.hypot(vx, vy);
            if (currentSpeed === 0) break;
            continue;
        }

        const stepDist = Math.min(stepLen, remaining);
        const dirX = vx / currentSpeed;
        const dirY = vy / currentSpeed;
        const prevX = x;
        const prevY = y;
        const nextX = x + dirX * stepDist;
        const nextY = y + dirY * stepDist;

        const wallHit = earliestWallHit(prevX, prevY, nextX, nextY, r, activeWalls);
        const boundaryHit = segmentBoundaryEntry(
            prevX,
            prevY,
            nextX,
            nextY,
            r,
            arenaWidth,
            arenaHeight
        );

        const wallT = wallHit?.t ?? Infinity;
        const boundaryT = boundaryHit?.t ?? Infinity;

        if (wallT <= boundaryT && wallHit) {
            x = prevX + (nextX - prevX) * wallT;
            y = prevY + (nextY - prevY) * wallT;
            bullet.x = x;
            bullet.y = y;
            return { hitWall: wallHit.wall };
        }

        if (boundaryHit && boundaryT <= 1) {
            if (boundaryT < 1e-6) {
                const reflected = reflectVelocityAtBoundary(vx, vy, boundaryHit.side);
                vx = reflected.vx;
                vy = reflected.vy;
                const snapped = snapBulletToBoundary(
                    x,
                    y,
                    boundaryHit.side,
                    r,
                    arenaWidth,
                    arenaHeight
                );
                x = snapped.x;
                y = snapped.y;
                currentSpeed = Math.hypot(vx, vy);
                if (currentSpeed === 0) break;
                continue;
            }

            x = prevX + (nextX - prevX) * boundaryT;
            y = prevY + (nextY - prevY) * boundaryT;
            const snapped = snapBulletToBoundary(
                x,
                y,
                boundaryHit.side,
                r,
                arenaWidth,
                arenaHeight
            );
            x = snapped.x;
            y = snapped.y;
            const reflected = reflectVelocityAtBoundary(vx, vy, boundaryHit.side);
            vx = reflected.vx;
            vy = reflected.vy;
            remaining -= stepDist * boundaryT;
            currentSpeed = Math.hypot(vx, vy);
            if (currentSpeed === 0) break;
            continue;
        }

        x = nextX;
        y = nextY;
        remaining -= stepDist;
    }

    bullet.x = x;
    bullet.y = y;
    bullet.vx = vx;
    bullet.vy = vy;

    return {};
}

export function reflectBulletOffBoundary(
    bullet: BulletState,
    arenaWidth: number,
    arenaHeight: number
): boolean {
    const r = TANK_BATTLE_CONSTANTS.BULLET_RADIUS;
    let bounced = false;

    if (bullet.x - r < 0) {
        bullet.x = r;
        bullet.vx = Math.abs(bullet.vx);
        bounced = true;
    }
    if (bullet.x + r > arenaWidth) {
        bullet.x = arenaWidth - r;
        bullet.vx = -Math.abs(bullet.vx);
        bounced = true;
    }
    if (bullet.y - r < 0) {
        bullet.y = r;
        bullet.vy = Math.abs(bullet.vy);
        bounced = true;
    }
    if (bullet.y + r > arenaHeight) {
        bullet.y = arenaHeight - r;
        bullet.vy = -Math.abs(bullet.vy);
        bounced = true;
    }

    return bounced;
}
