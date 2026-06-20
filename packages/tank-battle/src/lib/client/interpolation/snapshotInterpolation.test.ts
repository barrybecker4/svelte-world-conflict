import { describe, expect, it } from 'vitest';
import {
    extrapolatePositionSnapshot,
    lerpPositionSnapshot,
    type PositionSnapshot,
    type PositionSnapshotBullet,
    type PositionSnapshotTank
} from './snapshotInterpolation';
import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';

const ARENA_WIDTH = 800;
const ARENA_HEIGHT = 600;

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

describe('extrapolatePositionSnapshot', () => {
    const TICK_MS = TANK_BATTLE_CONSTANTS.TICK_MS;

    it('returns snapshot unchanged when elapsedMs is 0', () => {
        const snapshot = makeSnapshot({ 0: makeTank({ x: 100, vx: 7 }) });
        expect(extrapolatePositionSnapshot(snapshot, 0, ARENA_WIDTH, ARENA_HEIGHT)).toBe(snapshot);
    });

    it('returns snapshot unchanged when all tanks have zero velocity', () => {
        const snapshot = makeSnapshot({ 0: makeTank({ x: 50, vx: 0, vy: 0 }) });
        expect(extrapolatePositionSnapshot(snapshot, TICK_MS, ARENA_WIDTH, ARENA_HEIGHT)).toBe(snapshot);
    });

    it('advances tank by velocity × 1 tick', () => {
        const snapshot = makeSnapshot({ 0: makeTank({ x: 100, y: 50, vx: 7, vy: 0 }) });
        const result = extrapolatePositionSnapshot(snapshot, TICK_MS, ARENA_WIDTH, ARENA_HEIGHT);
        expect(result.tanks[0].x).toBeCloseTo(107);
        expect(result.tanks[0].y).toBeCloseTo(50);
    });

    it('advances in both axes', () => {
        const snapshot = makeSnapshot({ 0: makeTank({ x: 0, y: 0, vx: 4, vy: 3 }) });
        const result = extrapolatePositionSnapshot(snapshot, TICK_MS, ARENA_WIDTH, ARENA_HEIGHT);
        expect(result.tanks[0].x).toBeCloseTo(4);
        expect(result.tanks[0].y).toBeCloseTo(3);
    });

    it('skips tanks with zero velocity (e.g. dead tanks, whose velocity is zeroed on death)', () => {
        const snapshot = makeSnapshot({ 0: makeTank({ x: 0, vx: 0, vy: 0 }) });
        const result = extrapolatePositionSnapshot(snapshot, TICK_MS, ARENA_WIDTH, ARENA_HEIGHT);
        expect(result.tanks[0].x).toBe(0);
    });

    it('caps extrapolation at 3 ticks (150 ms)', () => {
        const snapshot = makeSnapshot({ 0: makeTank({ x: 0, vx: 7 }) });
        const result = extrapolatePositionSnapshot(snapshot, 1000, ARENA_WIDTH, ARENA_HEIGHT); // far beyond cap
        expect(result.tanks[0].x).toBeCloseTo(21); // 7 × 3 ticks
    });

    it('clamps x to arena width', () => {
        const snapshot = makeSnapshot({ 0: makeTank({ x: 798, vx: 10 }) });
        const result = extrapolatePositionSnapshot(snapshot, TICK_MS, ARENA_WIDTH, ARENA_HEIGHT);
        expect(result.tanks[0].x).toBeLessThanOrEqual(ARENA_WIDTH);
    });

    it('clamps y to arena height', () => {
        const snapshot = makeSnapshot({ 0: makeTank({ y: 598, vy: 10 }) });
        const result = extrapolatePositionSnapshot(snapshot, TICK_MS, ARENA_WIDTH, ARENA_HEIGHT);
        expect(result.tanks[0].y).toBeLessThanOrEqual(ARENA_HEIGHT);
    });

    it('extrapolates all tanks independently', () => {
        const snapshot = makeSnapshot({
            0: makeTank({ x: 0, vx: 7, vy: 0 }),
            1: makeTank({ y: 0, vx: 0, vy: 5 })
        });
        const result = extrapolatePositionSnapshot(snapshot, TICK_MS, ARENA_WIDTH, ARENA_HEIGHT);
        expect(result.tanks[0].x).toBeCloseTo(7);
        expect(result.tanks[1].y).toBeCloseTo(5);
    });
});
