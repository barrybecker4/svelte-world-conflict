import { describe, expect, it } from 'vitest';
import {
    lerpPositionSnapshot,
    type PositionSnapshot,
    type PositionSnapshotBullet,
    type PositionSnapshotTank
} from './snapshotInterpolation';

function makeTank(overrides: Partial<PositionSnapshotTank> = {}): PositionSnapshotTank {
    return { x: 0, y: 0, angle: 0, vx: 0, vy: 0, ...overrides };
}

function makeBullet(overrides: Partial<PositionSnapshotBullet> = {}): PositionSnapshotBullet {
    return { id: 'b1', x: 0, y: 0, ...overrides };
}

function makeSnapshot(
    tanks: Record<number, PositionSnapshotTank>,
    bullets: PositionSnapshotBullet[] = [],
    tick = 0
): PositionSnapshot {
    return { tick, tanks, bullets };
}

describe('lerpPositionSnapshot', () => {
    it('interpolates tank position at t=0.5', () => {
        const a = makeSnapshot({ 0: makeTank({ x: 0, y: 0 }) });
        const b = makeSnapshot({ 0: makeTank({ x: 100, y: 200 }) });
        const result = lerpPositionSnapshot(a, b, 0.5);
        expect(result.tanks[0].x).toBeCloseTo(50);
        expect(result.tanks[0].y).toBeCloseTo(100);
    });

    it('at t=0 returns position from a', () => {
        const a = makeSnapshot({ 0: makeTank({ x: 10, y: 20 }) });
        const b = makeSnapshot({ 0: makeTank({ x: 100, y: 200 }) });
        const result = lerpPositionSnapshot(a, b, 0);
        expect(result.tanks[0].x).toBeCloseTo(10);
        expect(result.tanks[0].y).toBeCloseTo(20);
    });

    it('at t=1 returns position from b', () => {
        const a = makeSnapshot({ 0: makeTank({ x: 10, y: 20 }) });
        const b = makeSnapshot({ 0: makeTank({ x: 100, y: 200 }) });
        const result = lerpPositionSnapshot(a, b, 1);
        expect(result.tanks[0].x).toBeCloseTo(100);
        expect(result.tanks[0].y).toBeCloseTo(200);
    });

    it('copies tank from b when a has no matching slot', () => {
        const a = makeSnapshot({});
        const b = makeSnapshot({ 0: makeTank({ x: 50, y: 50 }) });
        const result = lerpPositionSnapshot(a, b, 0.5);
        expect(result.tanks[0].x).toBe(50);
        expect(result.tanks[0].y).toBe(50);
    });

    it('interpolates angle taking the short path across the ±π boundary', () => {
        const a = makeSnapshot({ 0: makeTank({ angle: 3.0 }) });
        const b = makeSnapshot({ 0: makeTank({ angle: -3.0 }) });
        const result = lerpPositionSnapshot(a, b, 0.5);
        const angle = result.tanks[0].angle;
        expect(Math.abs(angle)).toBeGreaterThan(Math.PI / 2);
    });

    it('interpolates velocity', () => {
        const a = makeSnapshot({ 0: makeTank({ vx: 0, vy: 0 }) });
        const b = makeSnapshot({ 0: makeTank({ vx: 10, vy: -10 }) });
        const result = lerpPositionSnapshot(a, b, 0.5);
        expect(result.tanks[0].vx).toBeCloseTo(5);
        expect(result.tanks[0].vy).toBeCloseTo(-5);
    });

    it('interpolates matched bullets by id', () => {
        const bulletA = makeBullet({ id: 'b1', x: 0, y: 0 });
        const bulletB = makeBullet({ id: 'b1', x: 100, y: 0 });
        const a = makeSnapshot({}, [bulletA]);
        const b = makeSnapshot({}, [bulletB]);
        const result = lerpPositionSnapshot(a, b, 0.5);
        expect(result.bullets[0].x).toBeCloseTo(50);
    });

    it('copies new bullets (no prior id) directly from b', () => {
        const bulletB = makeBullet({ id: 'new', x: 42, y: 7 });
        const a = makeSnapshot({}, []);
        const b = makeSnapshot({}, [bulletB]);
        const result = lerpPositionSnapshot(a, b, 0.5);
        expect(result.bullets[0].x).toBe(42);
        expect(result.bullets[0].y).toBe(7);
    });

    it('uses tick from b', () => {
        const a = makeSnapshot({});
        const b = makeSnapshot({}, [], 99);
        const result = lerpPositionSnapshot(a, b, 0.5);
        expect(result.tick).toBe(99);
    });
});
