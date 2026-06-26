import { describe, it, expect } from 'vitest';
import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { TankState } from '$lib/game/entities/gameTypes';
import { applyTankInput, tryFireBullet, updateTankPosition } from './tankPhysics';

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

describe('tankPhysics', () => {
    it('stops when no movement keys are held', () => {
        const tank = makeTank({ vx: 3, vy: 2 });
        const startX = tank.x;
        const startY = tank.y;

        applyTankInput(tank, TANK_BATTLE_CONSTANTS.TANK_MOVE_SPEED, TANK_BATTLE_CONSTANTS.TANK_REVERSE_SPEED);
        updateTankPosition(tank, [], [], 800, 600);

        expect(tank.vx).toBe(0);
        expect(tank.vy).toBe(0);
        expect(tank.x).toBe(startX);
        expect(tank.y).toBe(startY);
    });

    it('moves along current heading only while forward is held', () => {
        const tank = makeTank({ angle: 0, input: { ...makeTank().input, thrustForward: true } });

        applyTankInput(tank, TANK_BATTLE_CONSTANTS.TANK_MOVE_SPEED, TANK_BATTLE_CONSTANTS.TANK_REVERSE_SPEED);
        updateTankPosition(tank, [], [], 800, 600);

        expect(tank.x).toBe(100 + TANK_BATTLE_CONSTANTS.TANK_MOVE_SPEED);
        expect(tank.y).toBe(100);
    });

    it('can turn and move in the same tick', () => {
        const tank = makeTank({
            angle: 0,
            input: { ...makeTank().input, thrustForward: true, rotateLeft: true }
        });

        applyTankInput(tank, TANK_BATTLE_CONSTANTS.TANK_MOVE_SPEED, TANK_BATTLE_CONSTANTS.TANK_REVERSE_SPEED);
        updateTankPosition(tank, [], [], 800, 600);

        expect(tank.angle).toBe(-TANK_BATTLE_CONSTANTS.TANK_ROTATION_SPEED);
        expect(tank.x).toBeCloseTo(100 + Math.cos(tank.angle) * TANK_BATTLE_CONSTANTS.TANK_MOVE_SPEED);
        expect(tank.y).toBeCloseTo(100 + Math.sin(tank.angle) * TANK_BATTLE_CONSTANTS.TANK_MOVE_SPEED);
    });
});

describe('tryFireBullet', () => {
    it('spawns at the barrel tip along the tank heading', () => {
        const barrel = TANK_BATTLE_CONSTANTS.BARREL_TIP_OFFSET;
        const tank = makeTank({ x: 200, y: 150, angle: 0, hasActiveBullet: false, firePressed: true });

        const result = tryFireBullet(tank, 1, TANK_BATTLE_CONSTANTS.BULLET_SPEED);
        expect(result).not.toBeNull();
        expect(result!.bullet.x).toBeCloseTo(200 + barrel);
        expect(result!.bullet.y).toBeCloseTo(150);
        expect(result!.bullet.vx).toBeCloseTo(TANK_BATTLE_CONSTANTS.BULLET_SPEED);
        expect(result!.bullet.vy).toBeCloseTo(0);
        expect(result!.bullet.age).toBe(0);
    });

    it('spawns with velocity along pi/2 and pi/4 headings', () => {
        const barrel = TANK_BATTLE_CONSTANTS.BARREL_TIP_OFFSET;
        const up = makeTank({ angle: Math.PI / 2, hasActiveBullet: false, firePressed: true });
        const diag = makeTank({ angle: Math.PI / 4, hasActiveBullet: false, firePressed: true });

        const upShot = tryFireBullet(up, 1, TANK_BATTLE_CONSTANTS.BULLET_SPEED)!;
        const diagShot = tryFireBullet(diag, 2, TANK_BATTLE_CONSTANTS.BULLET_SPEED)!;

        expect(upShot.bullet.x).toBeCloseTo(up.x);
        expect(upShot.bullet.y).toBeCloseTo(up.y + barrel);
        expect(upShot.bullet.vx).toBeCloseTo(0);
        expect(upShot.bullet.vy).toBeCloseTo(TANK_BATTLE_CONSTANTS.BULLET_SPEED);

        const speed = TANK_BATTLE_CONSTANTS.BULLET_SPEED;
        expect(diagShot.bullet.vx).toBeCloseTo(Math.cos(Math.PI / 4) * speed);
        expect(diagShot.bullet.vy).toBeCloseTo(Math.sin(Math.PI / 4) * speed);
    });

    it('does not fire while a bullet is active', () => {
        const tank = makeTank({ hasActiveBullet: true, firePressed: true });
        expect(tryFireBullet(tank, 1, TANK_BATTLE_CONSTANTS.BULLET_SPEED)).toBeNull();
    });

    it('does not fire while reload cooldown is active', () => {
        const tank = makeTank({ hasActiveBullet: false, fireCooldownRemaining: 3, firePressed: true });
        expect(tryFireBullet(tank, 1, TANK_BATTLE_CONSTANTS.BULLET_SPEED)).toBeNull();
    });

    it('starts reload cooldown when firing', () => {
        const tank = makeTank({ firePressed: true });
        tryFireBullet(tank, 1, TANK_BATTLE_CONSTANTS.BULLET_SPEED);
        expect(tank.fireCooldownRemaining).toBe(TANK_BATTLE_CONSTANTS.FIRE_COOLDOWN_TICKS);
    });

    it('does not fire without a fire input', () => {
        const tank = makeTank({ hasActiveBullet: false, firePressed: false });
        tank.input.fire = false;
        expect(tryFireBullet(tank, 1, TANK_BATTLE_CONSTANTS.BULLET_SPEED)).toBeNull();
    });

    it('matches drawTank barrel length constant', () => {
        expect(TANK_BATTLE_CONSTANTS.BARREL_TIP_OFFSET).toBe(14);
    });
});
