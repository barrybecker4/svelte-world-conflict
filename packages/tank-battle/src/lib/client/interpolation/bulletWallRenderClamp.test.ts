import { describe, expect, it } from 'vitest';
import type { ProjectilePose } from 'multiplayer-framework/client';
import { TANK_BATTLE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { BulletState, WallSegment } from '#lib/game/entities/gameTypes.js';
import { advanceBulletWithCollisions, bulletCircleRectCollision } from '#lib/game/simulation/collisions.js';
import { createBulletCoastSmoother } from './bulletCoastSmoother';
import { sampleRenderSnapshot, type TimedPositionSnapshot } from './snapshotInterpolation';

const tickMs = TANK_BATTLE_CONSTANTS.TICK_MS;
const r = TANK_BATTLE_CONSTANTS.BULLET_RADIUS;

/** Wall face the bullet approaches from the left. */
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

function tipInsideWall(x: number, y: number): boolean {
    return bulletCircleRectCollision(x, y, r, {
        x: wall.x,
        y: wall.y,
        width: wall.width,
        height: wall.height
    });
}

function pose(overrides: Partial<ProjectilePose> = {}): ProjectilePose {
    return { id: 'b1', x: 80, y: 200, vx: 20, vy: 0, ...overrides };
}

function timedAt(x: number, time: number): TimedPositionSnapshot {
    return {
        time,
        state: {
            tick: 1,
            entities: {},
            projectiles: [pose({ x })]
        }
    };
}

describe('bullet render vs walls under late ticks', () => {
    it('authoritative advance stops the tip at the wall face', () => {
        const bullet: BulletState = {
            id: 'b1',
            x: 80,
            y: 200,
            vx: 20,
            vy: 0,
            ownerId: 0,
            age: 1
        };
        const result = advanceBulletWithCollisions(bullet, [wall], 800, 600);
        expect(result.hitWall?.id).toBe('w1');
        expect(bullet.vx).toBe(0);
        expect(bullet.vy).toBe(0);
        // Swept entry lands on the expanded AABB (wall.x - radius), not deep inside.
        expect(bullet.x).toBeCloseTo(wall.x - r, 5);
        expect(bullet.x).toBeLessThan(wall.x + wall.width / 2);
    });

    it('on-time sampling keeps the coasted tip outside the wall', () => {
        const smoother = createBulletCoastSmoother();
        const a = timedAt(60, 1000);
        const b = timedAt(80, 1000);
        const { snapshot } = sampleRenderSnapshot(a, b, 1025, tickMs, smoother, [wall]);
        const tip = snapshot.projectiles[0]!;
        expect(tip.x).toBeLessThanOrEqual(wall.x - r + 1e-6);
        expect(tipInsideWall(tip.x, tip.y)).toBe(false);
    });

    it('without walls, overdue sampling still coasts through the wall (H1)', () => {
        const smoother = createBulletCoastSmoother();
        const a = timedAt(60, 1000);
        const b = timedAt(80, 1000);
        const { snapshot } = sampleRenderSnapshot(a, b, 1250, tickMs, smoother);
        const tip = snapshot.projectiles[0]!;
        expect(tip.x).toBeGreaterThan(wall.x);
    });

    it('with walls, overdue sampling clamps the tip to the wall face', () => {
        const smoother = createBulletCoastSmoother();
        const a = timedAt(60, 1000);
        const b = timedAt(80, 1000);
        // 50ms lerp window + 200ms overdue would otherwise coast ~4 ticks past the slab.
        // sampleRenderSnapshot clamps B→extrapolated against walls before coast.
        const { snapshot } = sampleRenderSnapshot(a, b, 1250, tickMs, smoother, [wall]);
        const tip = snapshot.projectiles[0]!;
        expect(tip.x).toBeCloseTo(wall.x - r, 5);
        expect(tip.x).toBeLessThan(wall.x + wall.width / 2);
        expect(tip.vx).toBe(0);
        expect(tip.vy).toBe(0);
    });

    it('frame-to-frame coast with walls does not embed the tip inside the slab', () => {
        const smoother = createBulletCoastSmoother();
        // Seed just before the wall, then integrate several rAF frames with a stale target.
        const target = pose({ x: 90, y: 200, vx: 20, vy: 0 });
        smoother.step([target], 1000, tickMs, { walls: [wall] });

        let tipX = target.x;
        for (let i = 1; i <= 8; i++) {
            const [posed] = smoother.step([target], 1000 + i * 16, tickMs, { walls: [wall] });
            tipX = posed!.x;
            expect(tipX).toBeLessThan(wall.x + wall.width / 2);
        }
        expect(tipX).toBeCloseTo(wall.x - r, 5);
    });
});
