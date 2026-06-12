import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { TankState, WallSegment } from '$lib/game/entities/gameTypes';

export function damageWall(wall: WallSegment): void {
    wall.health -= TANK_BATTLE_CONSTANTS.WALL_BULLET_DAMAGE;
    if (wall.health <= 0) {
        wall.health = 0;
        wall.destroyed = true;
    }
}

export function damageTank(tank: TankState): boolean {
    tank.health -= TANK_BATTLE_CONSTANTS.BULLET_DAMAGE;
    if (tank.health <= 0) {
        tank.health = 0;
        tank.alive = false;
        tank.vx = 0;
        tank.vy = 0;
        return true;
    }
    return false;
}
