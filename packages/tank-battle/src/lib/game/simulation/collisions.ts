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
    return dx * dx + dy * dy < dist * dist;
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
    const wallCenterX = wall.x + wall.width / 2;
    const wallCenterY = wall.y + wall.height / 2;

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

export function bulletHitsWall(bullet: BulletState, wall: WallSegment): boolean {
    if (wall.destroyed) return false;
    const r = TANK_BATTLE_CONSTANTS.BULLET_RADIUS;
    return circleRectCollision(bullet.x, bullet.y, r, {
        x: wall.x,
        y: wall.y,
        width: wall.width,
        height: wall.height
    });
}

export function bulletHitsTank(bullet: BulletState, tank: TankState): boolean {
    if (!tank.alive) return false;
    return circleCircleCollision(
        bullet.x,
        bullet.y,
        TANK_BATTLE_CONSTANTS.BULLET_RADIUS,
        tank.x,
        tank.y,
        TANK_BATTLE_CONSTANTS.TANK_RADIUS
    );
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
