import { TANK_BATTLE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { BulletState, TankBattleState, TankState, WallSegment } from '#lib/game/entities/gameTypes.js';
import { resolveTankAgainstWorld, resolveTankTankCollision, tankLodgedInWall } from './collisions';

function tankHasActiveBullet(state: TankBattleState, slotIndex: number): boolean {
    return state.bullets.some(b => b.ownerId === slotIndex);
}

export function applyTankControl(tank: TankState, moveSpeed: number, reverseSpeed: number): void {
    const { steer, thrust } = tank.control;
    const rot = TANK_BATTLE_CONSTANTS.TANK_ROTATION_SPEED;

    if (steer === 'left') {
        tank.angle -= rot;
    } else if (steer === 'right') {
        tank.angle += rot;
    }

    tank.vx = 0;
    tank.vy = 0;

    if (thrust === 'forwards') {
        tank.vx = Math.cos(tank.angle) * moveSpeed;
        tank.vy = Math.sin(tank.angle) * moveSpeed;
    } else if (thrust === 'backwards') {
        tank.vx = -Math.cos(tank.angle) * reverseSpeed;
        tank.vy = -Math.sin(tank.angle) * reverseSpeed;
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

    const startX = tank.x;
    const startY = tank.y;
    const { vx, vy } = tank;
    const wasLodged = tankLodgedInWall(tank, walls);

    const attempts: Array<[number, number]> = [
        [vx, vy],
        [vx, 0],
        [0, vy]
    ];
    for (const [dx, dy] of attempts) {
        if (dx === 0 && dy === 0) continue;
        tank.x = startX + dx;
        tank.y = startY + dy;
        for (const other of otherTanks) {
            resolveTankTankCollision(tank, other);
        }
        resolveTankAgainstWorld(tank, walls, arenaWidth, arenaHeight);
        if (wasLodged || !tankLodgedInWall(tank, walls)) return;
    }

    tank.x = startX;
    tank.y = startY;
    tank.vx = 0;
    tank.vy = 0;
}

export function tryFireBullet(
    tank: TankState,
    state: TankBattleState,
    nextBulletId: number,
    bulletSpeed: number
): { bullet: BulletState; nextId: number } | null {
    if (!tank.alive || tankHasActiveBullet(state, tank.slotIndex) || tank.fireCooldownRemaining > 0) {
        return null;
    }

    if (!tank.firePending) return null;

    tank.firePending = false;
    tank.fireCooldownRemaining = TANK_BATTLE_CONSTANTS.FIRE_COOLDOWN_TICKS;

    const barrelOffset = TANK_BATTLE_CONSTANTS.BARREL_TIP_OFFSET;
    const speed = bulletSpeed;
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
