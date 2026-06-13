import { describe, it, expect } from 'vitest';
import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { TankState } from '$lib/game/entities/gameTypes';
import { applyTankInput, updateTankPosition } from './tankPhysics';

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

        applyTankInput(tank);
        updateTankPosition(tank, [], [], 800, 600);

        expect(tank.vx).toBe(0);
        expect(tank.vy).toBe(0);
        expect(tank.x).toBe(startX);
        expect(tank.y).toBe(startY);
    });

    it('moves along current heading only while forward is held', () => {
        const tank = makeTank({ angle: 0, input: { ...makeTank().input, thrustForward: true } });

        applyTankInput(tank);
        updateTankPosition(tank, [], [], 800, 600);

        expect(tank.x).toBe(100 + TANK_BATTLE_CONSTANTS.TANK_MOVE_SPEED);
        expect(tank.y).toBe(100);
    });

    it('can turn and move in the same tick', () => {
        const tank = makeTank({
            angle: 0,
            input: { ...makeTank().input, thrustForward: true, rotateLeft: true }
        });

        applyTankInput(tank);
        updateTankPosition(tank, [], [], 800, 600);

        expect(tank.angle).toBe(-TANK_BATTLE_CONSTANTS.TANK_ROTATION_SPEED);
        expect(tank.x).toBeCloseTo(100 + Math.cos(tank.angle) * TANK_BATTLE_CONSTANTS.TANK_MOVE_SPEED);
        expect(tank.y).toBeCloseTo(100 + Math.sin(tank.angle) * TANK_BATTLE_CONSTANTS.TANK_MOVE_SPEED);
    });
});
