import { describe, expect, it } from 'vitest';
import {
    createRenderPositionsRef,
    lerpPositionSnapshot,
    mergeRenderState,
    resolveBulletRenderPos,
    resolveTankRenderPose,
    type PositionSnapshot,
    type PositionSnapshotBullet,
    type PositionSnapshotTank
} from './snapshotInterpolation';
import type { BulletState, TankState } from '$lib/game/entities/gameTypes';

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

function makeTankState(overrides: Partial<TankState> = {}): TankState {
    return {
        slotIndex: 0,
        x: 1,
        y: 2,
        angle: 0.5,
        vx: 0,
        vy: 0,
        health: 80,
        maxHealth: 100,
        alive: true,
        control: { steer: 'neutral', thrust: 'neutral' },
        firePending: false,
        fireCooldownRemaining: 0,
        ...overrides
    } as TankState;
}

function makeBulletState(overrides: Partial<BulletState> = {}): BulletState {
    return {
        id: 'b1',
        x: 10,
        y: 20,
        vx: 1,
        vy: 0,
        ownerId: 0,
        age: 0,
        ...overrides
    } as BulletState;
}

describe('resolveTankRenderPose', () => {
    it('returns authoritative pose when no interpolated positions are provided', () => {
        const tank = makeTankState();
        expect(resolveTankRenderPose(tank, 0, null)).toEqual({
            x: 1,
            y: 2,
            angle: 0.5,
            vx: 0,
            vy: 0
        });
    });

    it('uses interpolated pose when snapshot has the slot', () => {
        const tank = makeTankState();
        const positions: PositionSnapshot = {
            tick: 1,
            tanks: { 0: { x: 50, y: 60, angle: 1.5, vx: 2, vy: 3 } },
            bullets: []
        };
        expect(resolveTankRenderPose(tank, 0, positions)).toEqual({
            x: 50,
            y: 60,
            angle: 1.5,
            vx: 2,
            vy: 3
        });
    });

    it('falls back to authoritative pose when snapshot omits the slot', () => {
        const tank = makeTankState();
        const positions: PositionSnapshot = { tick: 1, tanks: {}, bullets: [] };
        expect(resolveTankRenderPose(tank, 0, positions)).toMatchObject({ x: 1, y: 2 });
    });
});

describe('resolveBulletRenderPos', () => {
    it('returns authoritative position when no interpolated positions are provided', () => {
        const bullet = makeBulletState();
        expect(resolveBulletRenderPos(bullet, null)).toEqual({ x: 10, y: 20 });
    });

    it('uses interpolated position when snapshot contains the bullet id', () => {
        const bullet = makeBulletState();
        const positions: PositionSnapshot = {
            tick: 1,
            tanks: {},
            bullets: [{ id: 'b1', x: 99, y: 88 }]
        };
        expect(resolveBulletRenderPos(bullet, positions)).toEqual({ x: 99, y: 88 });
    });

    it('falls back to authoritative position when snapshot omits the bullet id', () => {
        const bullet = makeBulletState({ id: 'missing' });
        const positions: PositionSnapshot = {
            tick: 1,
            tanks: {},
            bullets: [{ id: 'b1', x: 99, y: 88 }]
        };
        expect(resolveBulletRenderPos(bullet, positions)).toEqual({ x: 10, y: 20 });
    });
});

describe('mergeRenderState', () => {
    it('overlays interpolated tank and bullet positions onto authoritative state', () => {
        const event = {
            tanks: { 0: makeTankState() },
            bullets: [makeBulletState()]
        } as never;
        const position: PositionSnapshot = {
            tick: 5,
            tanks: { 0: { x: 50, y: 60, angle: 1.5, vx: 2, vy: 3 } },
            bullets: [{ id: 'b1', x: 30, y: 40 }]
        };

        const merged = mergeRenderState(event, position);

        expect(merged.tanks[0]).toMatchObject({
            x: 50,
            y: 60,
            angle: 1.5,
            health: 80,
            alive: true
        });
        expect(merged.bullets[0]).toMatchObject({ id: 'b1', x: 30, y: 40, age: 0 });
    });
});

describe('createRenderPositionsRef', () => {
    it('starts empty and accepts in-place updates without changing object identity', () => {
        const ref = createRenderPositionsRef();
        expect(ref.current).toBeNull();

        const positions: PositionSnapshot = { tick: 1, tanks: {}, bullets: [] };
        ref.current = positions;
        expect(ref.current).toBe(positions);

        ref.current = null;
        expect(ref.current).toBeNull();
    });
});
