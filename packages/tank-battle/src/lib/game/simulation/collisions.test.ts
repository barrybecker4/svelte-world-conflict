import { describe, it, expect } from 'vitest';
import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { BulletState, TankState } from '$lib/game/entities/gameTypes';
import {
    advanceBulletWithCollisions,
    bulletCircleRectCollision,
    bulletHitsWall,
    resolveTankTankCollision,
    resolveTankSpawnPositions,
    separateTankPair,
    sweptCircleRectCollision,
    tankOverlapsWall
} from './collisions';
import { simulateTick } from './tick';
import { createInitialState } from '$lib/game/state/TankBattleStateFactory';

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
        const origVx = bullet.vx;
        const origVy = bullet.vy;

        const { hitWall } = advanceBulletWithCollisions(bullet, [wall], 800, 600);

        expect(hitWall?.id).toBe('wall-0');
        expect(bullet.vx).toBeCloseTo(origVx, 5);
        expect(bullet.vy).toBeCloseTo(origVy, 5);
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
            simulateTick(state, Date.now());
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
