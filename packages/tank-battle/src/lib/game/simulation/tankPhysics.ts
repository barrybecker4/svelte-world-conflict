import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { TankState, WallSegment } from '$lib/game/entities/gameTypes';
import { clampTankToArena, resolveTankWallCollision } from './collisions';

export function applyTankInput(tank: TankState): void {
    const { input } = tank;
    const rot = TANK_BATTLE_CONSTANTS.TANK_ROTATION_SPEED;

    if (input.rotateLeft) {
        tank.angle -= rot;
    }
    if (input.rotateRight) {
        tank.angle += rot;
    }

    if (input.thrustForward) {
        tank.vx += Math.cos(tank.angle) * TANK_BATTLE_CONSTANTS.TANK_THRUST;
        tank.vy += Math.sin(tank.angle) * TANK_BATTLE_CONSTANTS.TANK_THRUST;
    }
    if (input.thrustReverse) {
        tank.vx -= Math.cos(tank.angle) * TANK_BATTLE_CONSTANTS.TANK_REVERSE_THRUST;
        tank.vy -= Math.sin(tank.angle) * TANK_BATTLE_CONSTANTS.TANK_REVERSE_THRUST;
    }
}

export function updateTankPosition(
    tank: TankState,
    walls: WallSegment[],
    arenaWidth: number,
    arenaHeight: number
): void {
    tank.vx *= TANK_BATTLE_CONSTANTS.TANK_FRICTION;
    tank.vy *= TANK_BATTLE_CONSTANTS.TANK_FRICTION;

    const speed = Math.sqrt(tank.vx * tank.vx + tank.vy * tank.vy);
    const maxSpeed = TANK_BATTLE_CONSTANTS.TANK_MAX_SPEED;
    if (speed > maxSpeed) {
        tank.vx = (tank.vx / speed) * maxSpeed;
        tank.vy = (tank.vy / speed) * maxSpeed;
    }

    tank.x += tank.vx;
    tank.y += tank.vy;

    for (const wall of walls) {
        resolveTankWallCollision(tank, wall, arenaWidth, arenaHeight);
    }
    clampTankToArena(tank, arenaWidth, arenaHeight);
}

export function tryFireBullet(
    tank: TankState,
    nextBulletId: number
): { bullet: import('$lib/game/entities/gameTypes').BulletState; nextId: number } | null {
    if (!tank.alive || tank.hasActiveBullet) return null;

    if (!tank.input.fire && !tank.firePressed) return null;

    const barrelOffset = TANK_BATTLE_CONSTANTS.TANK_RADIUS + 4;
    const speed = TANK_BATTLE_CONSTANTS.BULLET_SPEED;
    const id = `b-${nextBulletId}`;

    return {
        bullet: {
            id,
            x: tank.x + Math.cos(tank.angle) * barrelOffset,
            y: tank.y + Math.sin(tank.angle) * barrelOffset,
            vx: Math.cos(tank.angle) * speed,
            vy: Math.sin(tank.angle) * speed,
            ownerId: tank.slotIndex,
            age: 0
        },
        nextId: nextBulletId + 1
    };
}
