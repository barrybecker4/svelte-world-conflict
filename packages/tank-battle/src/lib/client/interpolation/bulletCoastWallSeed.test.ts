import { describe, expect, it } from 'vitest';
import type { ProjectilePose } from 'multiplayer-framework/client';
import { TANK_BATTLE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { WallSegment } from '#lib/game/entities/gameTypes.js';
import { createBulletCoastSmoother } from './bulletCoastSmoother';

const tickMs = TANK_BATTLE_CONSTANTS.TICK_MS;
const r = TANK_BATTLE_CONSTANTS.BULLET_RADIUS;
const contact = 100 - r;

const wall: WallSegment = {
    id: 'w1',
    x: 100,
    y: 180,
    width: 20,
    height: 40,
    health: 50,
    maxHealth: 50,
    destroyed: false
};

function pose(overrides: Partial<ProjectilePose> = {}): ProjectilePose {
    return { id: 'b1', x: 80, y: 200, vx: 20, vy: 0, ...overrides };
}

describe('bullet coast wall seed / soft-correct', () => {
    it('does not pin the tip at the wall when seeded from an overdue past-wall sample', () => {
        const smoother = createBulletCoastSmoother();
        // Late-tick extrapolate already past the slab.
        smoother.step([pose({ x: 120 })], 1000, tickMs, { walls: [wall] });

        const xs: number[] = [];
        for (let i = 1; i <= 20; i++) {
            const authX = 50 + i; // authority still approaching
            const [posed] = smoother.step([pose({ x: authX })], 1000 + i * 16, tickMs, {
                walls: [wall]
            });
            xs.push(posed!.x);
        }

        const stuckAtFace = xs.filter(x => Math.abs(x - contact) < 0.05).length;
        expect(stuckAtFace).toBeLessThan(xs.length / 2);
        // Soft-correct must be able to pull the tip back toward authority.
        expect(Math.min(...xs)).toBeLessThan(contact - 5);
    });

    it('does not spawn the tip behind the muzzle when a wall sits behind the tank', () => {
        const rearWall: WallSegment = {
            id: 'rear',
            x: 40,
            y: 180,
            width: 20,
            height: 40,
            health: 50,
            maxHealth: 50,
            destroyed: false
        };
        const muzzleX = 100;
        const [posed] = createBulletCoastSmoother().step(
            [pose({ x: muzzleX, y: 200, vx: 20, vy: 0 })],
            1000,
            tickMs,
            { walls: [rearWall] }
        );
        expect(posed!.x).toBeGreaterThanOrEqual(muzzleX - 0.01);
    });

    it('still clamps overdue coast to the forward wall face', () => {
        const smoother = createBulletCoastSmoother();
        // Seed in free space, then coast with a stale target so we race into the wall.
        smoother.step([pose({ x: 80 })], 1000, tickMs, { walls: [wall] });
        let tipX = 80;
        for (let i = 1; i <= 20; i++) {
            const [posed] = smoother.step([pose({ x: 80 })], 1000 + i * 16, tickMs, {
                walls: [wall]
            });
            tipX = posed!.x;
        }
        expect(tipX).toBeLessThanOrEqual(contact + 1e-6);
        expect(tipX).toBeGreaterThan(60);
    });
});
