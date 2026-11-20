import { describe, it, expect } from 'vitest';
import { TANK_BATTLE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { NEUTRAL_TANK_CONTROL } from '#lib/game/constants/tankControl.js';
import type { TankBattleState, TankState, WallSegment } from '#lib/game/entities/gameTypes.js';
import { resolveTankAgainstWorld, tankLodgedInWall } from './collisions';
import { applyTankControl, tryFireBullet, updateTankPosition } from './tankPhysics';

const MOVE_SPEED = 4;
const REVERSE_SPEED = 2.5;
const BULLET_SPEED = TANK_BATTLE_CONSTANTS.GAMEPLAY_SETTINGS.BULLET_SPEED.default;

function makeTank(overrides: Partial<TankState> = {}): TankState {
    return {
        slotIndex: 0,
        x: 100,
        y: 100,
        angle: 0,
        vx: 3,
        vy: 2,
        health: 100,
        maxHealth: 100,
        alive: true,
        control: { ...NEUTRAL_TANK_CONTROL },
        firePending: false,
        fireCooldownRemaining: 0,
        ...overrides
    };
}

function emptyState(): TankBattleState {
    return { bullets: [] } as unknown as TankBattleState;
}

describe('tankPhysics', () => {
    it('stops when no movement keys are held', () => {
        const tank = makeTank({ vx: 3, vy: 2 });
        const startX = tank.x;
        const startY = tank.y;

        applyTankControl(tank, MOVE_SPEED, REVERSE_SPEED);
        updateTankPosition(tank, [], [], 800, 600);

        expect(tank.vx).toBe(0);
        expect(tank.vy).toBe(0);
        expect(tank.x).toBe(startX);
        expect(tank.y).toBe(startY);
    });

    it('moves along current heading only while forward is held', () => {
        const tank = makeTank({
            angle: 0,
            control: { steer: 'straight', thrust: 'forwards' }
        });

        applyTankControl(tank, MOVE_SPEED, REVERSE_SPEED);
        updateTankPosition(tank, [], [], 800, 600);

        expect(tank.x).toBe(100 + MOVE_SPEED);
        expect(tank.y).toBe(100);
    });

    it('can turn and move in the same tick', () => {
        const tank = makeTank({
            angle: 0,
            control: { steer: 'left', thrust: 'forwards' }
        });

        applyTankControl(tank, MOVE_SPEED, REVERSE_SPEED);
        updateTankPosition(tank, [], [], 800, 600);

        expect(tank.angle).toBe(-TANK_BATTLE_CONSTANTS.TANK_ROTATION_SPEED);
        expect(tank.x).toBeCloseTo(100 + Math.cos(tank.angle) * MOVE_SPEED);
        expect(tank.y).toBeCloseTo(100 + Math.sin(tank.angle) * MOVE_SPEED);
    });
});

describe('tryFireBullet', () => {
    it('spawns at the barrel tip along the tank heading', () => {
        const barrel = TANK_BATTLE_CONSTANTS.BARREL_TIP_OFFSET;
        const tank = makeTank({ x: 200, y: 150, angle: 0, firePending: true });

        const result = tryFireBullet(tank, emptyState(), 1, BULLET_SPEED);
        expect(result).not.toBeNull();
        expect(result!.bullet.x).toBeCloseTo(200 + barrel);
        expect(result!.bullet.y).toBeCloseTo(150);
        expect(result!.bullet.vx).toBeCloseTo(BULLET_SPEED);
        expect(result!.bullet.vy).toBeCloseTo(0);
        expect(result!.bullet.age).toBe(0);
    });

    it('spawns with velocity along pi/2 and pi/4 headings', () => {
        const barrel = TANK_BATTLE_CONSTANTS.BARREL_TIP_OFFSET;
        const up = makeTank({ angle: Math.PI / 2, firePending: true });
        const diag = makeTank({ angle: Math.PI / 4, firePending: true });

        const upShot = tryFireBullet(up, emptyState(), 1, BULLET_SPEED)!;
        const diagShot = tryFireBullet(diag, emptyState(), 2, BULLET_SPEED)!;

        expect(upShot.bullet.x).toBeCloseTo(up.x);
        expect(upShot.bullet.y).toBeCloseTo(up.y + barrel);
        expect(upShot.bullet.vx).toBeCloseTo(0);
        expect(upShot.bullet.vy).toBeCloseTo(BULLET_SPEED);

        expect(diagShot.bullet.vx).toBeCloseTo(Math.cos(Math.PI / 4) * BULLET_SPEED);
        expect(diagShot.bullet.vy).toBeCloseTo(Math.sin(Math.PI / 4) * BULLET_SPEED);
    });

    it('does not fire while a bullet is active', () => {
        const tank = makeTank({ firePending: true });
        const state = {
            bullets: [{ id: 'b-1', x: 0, y: 0, vx: 1, vy: 0, ownerId: 0, age: 0 }]
        } as TankBattleState;
        expect(tryFireBullet(tank, state, 1, BULLET_SPEED)).toBeNull();
    });

    it('does not fire while reload cooldown is active', () => {
        const tank = makeTank({ fireCooldownRemaining: 3, firePending: true });
        expect(tryFireBullet(tank, emptyState(), 1, BULLET_SPEED)).toBeNull();
    });

    it('starts reload cooldown when firing', () => {
        const tank = makeTank({ firePending: true });
        tryFireBullet(tank, emptyState(), 1, BULLET_SPEED);
        expect(tank.fireCooldownRemaining).toBe(TANK_BATTLE_CONSTANTS.FIRE_COOLDOWN_TICKS);
    });

    it('does not fire without firePending', () => {
        const tank = makeTank({ firePending: false });
        expect(tryFireBullet(tank, emptyState(), 1, BULLET_SPEED)).toBeNull();
    });

    it('matches drawTank barrel length constant', () => {
        expect(TANK_BATTLE_CONSTANTS.BARREL_TIP_OFFSET).toBe(14);
    });
});

describe('tank border and wall lodging (#266)', () => {
    const R = TANK_BATTLE_CONSTANTS.TANK_RADIUS;

    function wall(x: number, y: number, size = 20): WallSegment {
        return { id: `w-${x}-${y}`, x, y, width: size, height: size, health: 50, maxHealth: 50, destroyed: false };
    }

    it('does not let a neighbouring tank push it into a wall', () => {
        const walls = [wall(700, 540)];
        const tank = makeTank({ x: 711, y: 560 + R, vx: 0, vy: -1 });
        const other = makeTank({ slotIndex: 1, x: 711, y: 560 + R + 2 * R - 3, vx: 0, vy: 0 });

        updateTankPosition(tank, walls, [other], 800, 680);

        expect(tankLodgedInWall(tank, walls)).toBe(false);
    });

    it('does not creep into a slot narrower than the tank', () => {
        const walls = [wall(260, 620), wall(300, 620)];
        const tank = makeTank({ x: 290, y: 640 + R + 1 });

        for (let i = 0; i < 20; i++) {
            tank.vx = 0;
            tank.vy = -3;
            updateTankPosition(tank, walls, [], 800, 680);
            expect(tankLodgedInWall(tank, walls)).toBe(false);
        }
    });

    it('never pushes a tank out of a border-flush wall through the border', () => {
        const walls = [wall(780, 660)];
        const tank = makeTank({ x: 780 - R + 2, y: 669 });

        resolveTankAgainstWorld(tank, walls, 800, 680);

        expect(tank.x).toBeLessThanOrEqual(780 - R);
        expect(tank.y).toBeLessThanOrEqual(680 - R);
        expect(tankLodgedInWall(tank, walls)).toBe(false);
    });

    it('can drive away from the bottom-right corner after being wedged there', () => {
        const tank = makeTank({ x: 800 - R, y: 680 - R, angle: Math.PI, vx: 0, vy: 0 });
        tank.control = { steer: 'straight', thrust: 'forwards' };

        for (let i = 0; i < 10; i++) {
            applyTankControl(tank, MOVE_SPEED, REVERSE_SPEED);
            updateTankPosition(tank, [], [], 800, 680);
        }

        expect(tank.x).toBeLessThan(800 - R - 30);
    });
});
