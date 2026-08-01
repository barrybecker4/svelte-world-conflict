import { describe, expect, it } from 'vitest';
import { createBulletCoastSmoother } from './bulletCoastSmoother';
import type { ProjectilePose } from 'multiplayer-framework/client';

function bullet(overrides: Partial<ProjectilePose> = {}): ProjectilePose {
    return { id: 'b1', x: 0, y: 0, vx: 20, vy: 0, ...overrides };
}

describe('createBulletCoastSmoother', () => {
    it('coasts smoothly across frames at constant velocity', () => {
        const smoother = createBulletCoastSmoother();
        const tickMs = 50;
        const vx = 20;

        // Targets track the usual A/B sample (also advancing ~v per tick).
        const a = smoother.step([bullet({ x: 0, y: 0, vx, vy: 0 })], 1000, tickMs);
        expect(a[0]!.x).toBeCloseTo(0);

        const b = smoother.step([bullet({ x: 10, y: 0, vx, vy: 0 })], 1025, tickMs);
        // 25ms = 0.5 tick → +10px
        expect(b[0]!.x).toBeCloseTo(10);

        const c = smoother.step([bullet({ x: 20, y: 0, vx, vy: 0 })], 1050, tickMs);
        expect(c[0]!.x).toBeCloseTo(20);
    });

    it('does not introduce large frame-to-frame jumps while coasting', () => {
        const smoother = createBulletCoastSmoother();
        const tickMs = 50;
        const xs: number[] = [];
        let target = bullet({ x: 0, y: 0, vx: 40, vy: 0 });

        for (let i = 0; i < 10; i++) {
            const now = 1000 + i * 16;
            // Advance snapshot target in 50ms steps (20 Hz), frames at ~60 Hz
            if (i > 0 && i % 3 === 0) {
                target = { ...target, x: target.x + target.vx };
            }
            const [posed] = smoother.step([target], now, tickMs);
            xs.push(posed!.x);
        }

        for (let i = 1; i < xs.length; i++) {
            const step = xs[i]! - xs[i - 1]!;
            expect(step).toBeGreaterThanOrEqual(-0.5);
            // One 16ms frame at 40 px/tick ≈ 12.8px; allow soft-correct headroom
            expect(step).toBeLessThanOrEqual(18);
        }
    });

    it('snaps to target when velocity changes (ricochet)', () => {
        const smoother = createBulletCoastSmoother();
        smoother.step([bullet({ x: 100, y: 50, vx: 20, vy: 0 })], 1000, 50);
        const after = smoother.step([bullet({ x: 100, y: 50, vx: -20, vy: 0 })], 1016, 50);
        expect(after[0]!.x).toBeCloseTo(100);
        expect(after[0]!.vx).toBeCloseTo(-20);
    });

    it('drops entries for bullets that disappear', () => {
        const smoother = createBulletCoastSmoother();
        smoother.step([bullet()], 1000, 50);
        expect(smoother.step([], 1016, 50)).toEqual([]);
        // Respawn same id starts fresh at target
        const again = smoother.step([bullet({ x: 5, y: 5 })], 1032, 50);
        expect(again[0]!.x).toBeCloseTo(5);
        expect(again[0]!.y).toBeCloseTo(5);
    });
});
