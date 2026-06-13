import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { TankState, WallSegment } from '$lib/game/entities/gameTypes';
import { clampTankToArena, resolveTankTankCollision, resolveTankWallCollision } from './collisions';

export function applyTankInput(tank: TankState): void {
    const { input } = tank;
    const rot = TANK_BATTLE_CONSTANTS.TANK_ROTATION_SPEED;

    if (input.rotateLeft) {
        tank.angle -= rot;
    }
    if (input.rotateRight) {
        tank.angle += rot;
    }

    tank.vx = 0;
    tank.vy = 0;

    if (input.thrustForward) {
        tank.vx = Math.cos(tank.angle) * TANK_BATTLE_CONSTANTS.TANK_MOVE_SPEED;
        tank.vy = Math.sin(tank.angle) * TANK_BATTLE_CONSTANTS.TANK_MOVE_SPEED;
    } else if (input.thrustReverse) {
        tank.vx = -Math.cos(tank.angle) * TANK_BATTLE_CONSTANTS.TANK_REVERSE_SPEED;
        tank.vy = -Math.sin(tank.angle) * TANK_BATTLE_CONSTANTS.TANK_REVERSE_SPEED;
    }
}

export function updateTankPosition(
    tank: TankState,
    walls: WallSegment[],
    otherTanks: TankState[],
    arenaWidth: number,
    arenaHeight: number
): void {
    if (tank.vx === 0 && tank.vy === 0) return;

    tank.x += tank.vx;
    tank.y += tank.vy;

    for (const wall of walls) {
        resolveTankWallCollision(tank, wall, arenaWidth, arenaHeight);
    }
    for (const other of otherTanks) {
        resolveTankTankCollision(tank, other);
    }
    clampTankToArena(tank, arenaWidth, arenaHeight);
}

export function tryFireBullet(
    tank: TankState,
    nextBulletId: number
): { bullet: import('$lib/game/entities/gameTypes').BulletState; nextId: number } | null {
    if (!tank.alive || tank.hasActiveBullet) return null;

    if (!tank.input.fire && !tank.firePressed) return null;

    const barrelOffset = TANK_BATTLE_CONSTANTS.BARREL_TIP_OFFSET;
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
