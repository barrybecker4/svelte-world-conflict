import { describe, it, expect } from 'vitest';
import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { TankState } from '$lib/game/entities/gameTypes';
import { resolveTankTankCollision, separateTankPair } from './collisions';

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
