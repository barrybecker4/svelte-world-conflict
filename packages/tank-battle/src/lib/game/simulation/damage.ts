import type { TankState, WallSegment } from '#lib/game/entities/gameTypes.js';

export function damageWall(wall: WallSegment, damage: number): void {
    wall.health -= damage;
    if (wall.health <= 0) {
        wall.health = 0;
        wall.destroyed = true;
    }
}

export function damageTank(tank: TankState, damage: number): boolean {
    tank.health -= damage;
    if (tank.health <= 0) {
        tank.health = 0;
        tank.alive = false;
        tank.vx = 0;
        tank.vy = 0;
        return true;
    }
    return false;
}
