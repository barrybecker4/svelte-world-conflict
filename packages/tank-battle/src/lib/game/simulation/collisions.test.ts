import { describe, it, expect } from 'vitest';
import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { BulletState, TankState } from '$lib/game/entities/gameTypes';
import {
    advanceBulletWithCollisions,
    bulletCircleRectCollision,
    bulletHitsTank,
    bulletHitsTankThisTick,
    bulletHitsWall,
    circleInsideArena,
    resolveTankTankCollision,
    resolveTankSpawnPositions,
    separateTankPair,
    sweptCircleRectCollision,
    tankOverlapsWall
} from './collisions';
import { simulateTick } from './tick';
import { createInitialState } from '$lib/game/state/TankBattleStateFactory';
import { buildWallsFromMap, getMapById } from '$lib/game/maps';

function makeTank(overrides: Partial<TankState> = {}): TankState {
    return {
        slotIndex: 0,
        x: 100,
        y: 100,
        angle: 0,
        vx: 0,
        vy: 0,
        health: 100,
        maxHealth: 100,
        alive: true,
        hasActiveBullet: false,
        fireCooldownRemaining: 0,
        firePressed: false,
        input: {
            rotateLeft: false,
            rotateRight: false,
            thrustForward: false,
            thrustReverse: false,
            fire: false
        },
        ...overrides
    };
}

describe('tank-tank collisions', () => {
    const minDist = TANK_BATTLE_CONSTANTS.TANK_RADIUS * 2;

    it('blocks a moving tank from entering another tank', () => {
        const mover = makeTank({ slotIndex: 0, x: 100, y: 100, vx: 4, vy: 0 });
        const other = makeTank({ slotIndex: 1, x: 112, y: 100 });

        mover.x += mover.vx;
        resolveTankTankCollision(mover, other);

        const dx = mover.x - other.x;
        const dy = mover.y - other.y;
        expect(Math.sqrt(dx * dx + dy * dy)).toBeGreaterThanOrEqual(minDist - 0.001);
        expect(mover.vx).toBe(0);
    });

    it('separates tanks that are already overlapping', () => {
        const a = makeTank({ slotIndex: 0, x: 100, y: 100 });
        const b = makeTank({ slotIndex: 1, x: 105, y: 100 });

        separateTankPair(a, b);

        const dx = a.x - b.x;
        const dy = a.y - b.y;
        expect(Math.sqrt(dx * dx + dy * dy)).toBeGreaterThanOrEqual(minDist - 0.001);
    });

    it('separates tanks stacked on the same position', () => {
        const a = makeTank({ slotIndex: 0, x: 200, y: 200 });
        const b = makeTank({ slotIndex: 1, x: 200, y: 200 });

        separateTankPair(a, b);

        const dx = a.x - b.x;
        const dy = a.y - b.y;
        expect(Math.sqrt(dx * dx + dy * dy)).toBeGreaterThanOrEqual(minDist - 0.001);
    });
});

describe('resolveTankSpawnPositions', () => {
    it('pushes a tank out of a wall it starts inside', () => {
        const wall = {
            id: 'wall-0',
            x: 80,
            y: 80,
            width: 20,
            height: 20,
            health: 50,
            maxHealth: 50,
            destroyed: false
        };
        const tank = makeTank({ x: 80, y: 80 });

        resolveTankSpawnPositions([tank], [wall], 800, 600);

        expect(tankOverlapsWall(tank, wall)).toBe(false);
    });
});

describe('bullet wall collision', () => {
    const wall = {
        id: 'wall-0',
        x: 100,
        y: 100,
        width: 20,
        height: 20,
        health: 50,
        maxHealth: 50,
        destroyed: false
    };

    function makeBullet(overrides: Partial<BulletState> = {}): BulletState {
        return {
            id: 'b-1',
            x: 0,
            y: 0,
            vx: 0,
            vy: 0,
            ownerId: 0,
            age: 1,
            ...overrides
        };
    }

    it('detects swept hits along the movement segment', () => {
        const prevX = 92;
        const prevY = 110;
        const x = prevX + TANK_BATTLE_CONSTANTS.BULLET_SPEED;
        const y = prevY;
        const r = TANK_BATTLE_CONSTANTS.BULLET_RADIUS;

        expect(circleRectCollisionAt(prevX, prevY, r, wall)).toBe(false);
        expect(sweptCircleRectCollision(prevX, prevY, x, y, r, wall)).toBe(true);
        expect(bulletHitsWall(makeBullet({ x, y, vx: x - prevX, vy: 0 }), wall, prevX, prevY)).toBe(
            true
        );
    });

    it('detects hits when the bullet ends inside the wall', () => {
        const prevX = 91;
        const prevY = 110;
        const x = prevX + TANK_BATTLE_CONSTANTS.BULLET_SPEED;
        const y = prevY;

        expect(bulletHitsWall(makeBullet({ x, y, vx: x - prevX, vy: 0 }), wall, prevX, prevY)).toBe(
            true
        );
    });

    it('registers grazing contact at exactly bullet radius', () => {
        const r = TANK_BATTLE_CONSTANTS.BULLET_RADIUS;
        expect(bulletCircleRectCollision(wall.x - r, wall.y + 10, r, wall)).toBe(true);
    });

    it('stops bullets during sub-stepped movement before they cross a wall', () => {
        const bullet = makeBullet({
            x: 91,
            y: 110,
            vx: TANK_BATTLE_CONSTANTS.BULLET_SPEED,
            vy: 0
        });

        const { hitWall } = advanceBulletWithCollisions(bullet, [wall], 800, 600);

        expect(hitWall?.id).toBe('wall-0');
        expect(bullet.x).toBeLessThanOrEqual(wall.x + TANK_BATTLE_CONSTANTS.BULLET_RADIUS);
    });

    it('does not ricochet off internal walls', () => {
        const bullet = makeBullet({
            x: 91,
            y: 110,
            vx: TANK_BATTLE_CONSTANTS.BULLET_SPEED,
            vy: 0
        });

        const { hitWall } = advanceBulletWithCollisions(bullet, [wall], 800, 600);

        expect(hitWall?.id).toBe('wall-0');
        expect(bullet.vx).toBe(0);
        expect(bullet.vy).toBe(0);
    });

    it('stops on wall overlap at arena edge instead of boundary ricochet', () => {
        const edgeWall = {
            id: 'edge',
            x: 780,
            y: 40,
            width: 20,
            height: 20,
            health: 50,
            maxHealth: 50,
            destroyed: false
        };
        const r = TANK_BATTLE_CONSTANTS.BULLET_RADIUS;
        const bullet = makeBullet({
            x: 797,
            y: 50,
            vx: TANK_BATTLE_CONSTANTS.BULLET_SPEED,
            vy: 0
        });

        expect(circleInsideArena(bullet.x, bullet.y, r, 800, 600)).toBe(false);
        expect(bulletCircleRectCollision(bullet.x, bullet.y, r, edgeWall)).toBe(true);

        const { hitWall } = advanceBulletWithCollisions(bullet, [edgeWall], 800, 600);

        expect(hitWall?.id).toBe('edge');
        expect(bullet.vx).toBe(0);
        expect(bullet.vy).toBe(0);
    });

    it('ricochets only off the arena boundary', () => {
        const bullet = makeBullet({
            x: 792,
            y: 300,
            vx: TANK_BATTLE_CONSTANTS.BULLET_SPEED,
            vy: 0
        });

        const { hitWall } = advanceBulletWithCollisions(bullet, [wall], 800, 600);

        expect(hitWall).toBeUndefined();
        expect(bullet.vx).toBeLessThan(0);
        expect(bullet.x).toBeLessThanOrEqual(800 - TANK_BATTLE_CONSTANTS.BULLET_RADIUS);
    });

    it('does not let bullets pass through a wall over many simulated ticks', () => {
        const state = createInitialState('tb-test', 'arena-classic', [
            { slotIndex: 0, name: 'Shooter', color: '#fff', isAI: false },
            { slotIndex: 1, name: 'Target', color: '#000', isAI: true }
        ]);
        state.phase = 'playing';

        const wallSegment = state.walls.find(w => !w.destroyed)!;
        const bulletY = wallSegment.y + wallSegment.height / 2;
        const startX = wallSegment.x - 30;

        state.bullets = [
            {
                id: 'b-test',
                x: startX,
                y: bulletY,
                vx: TANK_BATTLE_CONSTANTS.BULLET_SPEED,
                vy: 0,
                ownerId: 0,
                age: 1
            }
        ];

        let passedThrough = false;
        for (let tick = 0; tick < 8; tick++) {
            const beforeX = state.bullets[0]?.x ?? Infinity;
            simulateTick(state);
            const bullet = state.bullets[0];
            if (!bullet) break;

            const crossedWall =
                beforeX + TANK_BATTLE_CONSTANTS.BULLET_RADIUS < wallSegment.x &&
                bullet.x - TANK_BATTLE_CONSTANTS.BULLET_RADIUS > wallSegment.x + wallSegment.width;
            if (crossedWall) {
                passedThrough = true;
                break;
            }
        }

        expect(passedThrough).toBe(false);
    });

    it('damages the sub-tile first contacted along the shot line', () => {
        const walls = buildWallsFromMap(getMapById('arena-classic')).filter(w => !w.destroyed);
        const target = walls.find(w => w.x === 240 && w.y === 40)!;
        const bullet = makeBullet({
            x: target.x - 12,
            y: target.y + target.height / 2,
            vx: TANK_BATTLE_CONSTANTS.BULLET_SPEED,
            vy: 0
        });

        const { hitWall } = advanceBulletWithCollisions(bullet, walls, 800, 600);

        expect(hitWall?.id).toBe(target.id);
        expect(bullet.vx).toBe(0);
    });

    it('does not boundary-ricochet before hitting a wall on the shot path', () => {
        const state = createInitialState('t', 'arena-classic', [
            { slotIndex: 0, name: 'A', color: '#fff', isAI: false }
        ]);
        const walls = state.walls.filter(w => !w.destroyed);
        const target = walls.find(w => w.x === 240 && w.y === 40)!;
        const bullet = makeBullet({
            x: target.x - 30,
            y: target.y + target.height / 2,
            vx: TANK_BATTLE_CONSTANTS.BULLET_SPEED,
            vy: 0
        });

        let bounces = 0;
        for (let t = 0; t < 10; t++) {
            const prevVx = bullet.vx;
            const { hitWall } = advanceBulletWithCollisions(
                bullet,
                walls,
                state.arenaWidth,
                state.arenaHeight
            );
            if (Math.sign(prevVx) !== Math.sign(bullet.vx) && bullet.vx !== 0) bounces++;
            if (hitWall) {
                expect(bounces).toBe(0);
                expect(hitWall.id).toBe(target.id);
                return;
            }
        }

        expect.fail('bullet never hit target wall');
    });
});

function circleRectCollisionAt(
    cx: number,
    cy: number,
    radius: number,
    rect: { x: number; y: number; width: number; height: number }
): boolean {
    const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.width));
    const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.height));
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy < radius * radius;
}

describe('bullet tank collision', () => {
    function makeTank(overrides: Partial<TankState> = {}): TankState {
        return {
            slotIndex: 1,
            x: 200,
            y: 200,
            angle: 0,
            vx: 0,
            vy: 0,
            health: 100,
            maxHealth: 100,
            alive: true,
            hasActiveBullet: false,
            fireCooldownRemaining: 0,
            firePressed: false,
            input: {
                rotateLeft: false,
                rotateRight: false,
                thrustForward: false,
                thrustReverse: false,
                fire: false
            },
            ...overrides
        };
    }

    function makeBullet(overrides: Partial<BulletState> = {}): BulletState {
        return {
            id: 'b-1',
            x: 0,
            y: 0,
            vx: 0,
            vy: 0,
            ownerId: 0,
            age: 1,
            ...overrides
        };
    }

    it('detects grazed tank hits via swept collision helpers', () => {
        const tank = makeTank({ x: 200, y: 200 });
        const prevX = 150;
        const prevY = 150;
        const x = prevX + 60;
        const y = prevY + 60;

        expect(
            bulletHitsTank(
                makeBullet({ x, y, vx: x - prevX, vy: y - prevY }),
                tank,
                prevX,
                prevY
            )
        ).toBe(true);
    });

    it('uses the tick start pose after arena ricochet instead of vx-derived prev', () => {
        const tank = makeTank({ x: 790, y: 295 });
        const bullet = makeBullet({
            x: 788,
            y: 300,
            vx: TANK_BATTLE_CONSTANTS.BULLET_SPEED,
            vy: 0
        });
        const bulletStartX = bullet.x;
        const bulletStartY = bullet.y;

        advanceBulletWithCollisions(bullet, [], 800, 600);

        expect(
            bulletHitsTankThisTick(bullet, tank, bulletStartX, bulletStartY, tank.x, tank.y)
        ).toBe(true);
    });

    it('detects hits when a tank crosses the bullet path during the same tick', () => {
        const tank = makeTank({ x: 55, y: 210 });
        const bullet = makeBullet({
            x: 50,
            y: 200,
            vx: TANK_BATTLE_CONSTANTS.BULLET_SPEED,
            vy: 0
        });
        const bulletStartX = bullet.x;
        const bulletStartY = bullet.y;
        const tankStartX = tank.x;
        const tankStartY = tank.y;

        advanceBulletWithCollisions(bullet, [], 800, 600);
        tank.y -= TANK_BATTLE_CONSTANTS.TANK_MOVE_SPEED;

        expect(
            bulletHitsTankThisTick(
                bullet,
                tank,
                bulletStartX,
                bulletStartY,
                tankStartX,
                tankStartY
            )
        ).toBe(true);
    });
});
