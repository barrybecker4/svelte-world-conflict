import { describe, expect, it } from 'vitest';
import {
    advanceRenderSnapshots,
    createRenderPositionsRef,
    extrapolatePositionSnapshot,
    lerpPositionSnapshot,
    resolveEntityRenderPose,
    resolveLerpStartSnapshot,
    resolveProjectileRenderPos,
    sampleRenderSnapshot,
    type EntityPose,
    type PositionSnapshot,
    type ProjectilePose
} from './snapshotInterpolation';
import { shouldPushRenderSnapshot } from './renderSnapshot';

function makeEntity(overrides: Partial<EntityPose> = {}): EntityPose {
    return { x: 0, y: 0, angle: 0, vx: 0, vy: 0, ...overrides };
}

function makeProjectile(overrides: Partial<ProjectilePose> = {}): ProjectilePose {
    return { id: 'b1', x: 0, y: 0, vx: 0, vy: 0, ...overrides };
}

function makeSnapshot(
    entities: Record<number, EntityPose>,
    projectiles: ProjectilePose[] = [],
    tick = 0
): PositionSnapshot {
    return { tick, entities, projectiles };
}

describe('lerpPositionSnapshot', () => {
    it('interpolates entity position at t=0.5', () => {
        const a = makeSnapshot({ 0: makeEntity({ x: 0, y: 0 }) });
        const b = makeSnapshot({ 0: makeEntity({ x: 100, y: 200 }) });
        const result = lerpPositionSnapshot(a, b, 0.5);
        expect(result.entities[0].x).toBeCloseTo(50);
        expect(result.entities[0].y).toBeCloseTo(100);
    });

    it('at t=0 returns position from a', () => {
        const a = makeSnapshot({ 0: makeEntity({ x: 10, y: 20 }) });
        const b = makeSnapshot({ 0: makeEntity({ x: 100, y: 200 }) });
        const result = lerpPositionSnapshot(a, b, 0);
        expect(result.entities[0].x).toBeCloseTo(10);
        expect(result.entities[0].y).toBeCloseTo(20);
    });

    it('at t=1 returns position from b', () => {
        const a = makeSnapshot({ 0: makeEntity({ x: 10, y: 20 }) });
        const b = makeSnapshot({ 0: makeEntity({ x: 100, y: 200 }) });
        const result = lerpPositionSnapshot(a, b, 1);
        expect(result.entities[0].x).toBeCloseTo(100);
        expect(result.entities[0].y).toBeCloseTo(200);
    });

    it('copies entity from b when a has no matching slot', () => {
        const a = makeSnapshot({});
        const b = makeSnapshot({ 0: makeEntity({ x: 50, y: 50 }) });
        const result = lerpPositionSnapshot(a, b, 0.5);
        expect(result.entities[0].x).toBe(50);
        expect(result.entities[0].y).toBe(50);
    });

    it('interpolates angle taking the short path across the ±π boundary', () => {
        const a = makeSnapshot({ 0: makeEntity({ angle: 3.0 }) });
        const b = makeSnapshot({ 0: makeEntity({ angle: -3.0 }) });
        const result = lerpPositionSnapshot(a, b, 0.5);
        const angle = result.entities[0].angle;
        expect(Math.abs(angle)).toBeGreaterThan(Math.PI / 2);
    });

    it('interpolates velocity', () => {
        const a = makeSnapshot({ 0: makeEntity({ vx: 0, vy: 0 }) });
        const b = makeSnapshot({ 0: makeEntity({ vx: 10, vy: -10 }) });
        const result = lerpPositionSnapshot(a, b, 0.5);
        expect(result.entities[0].vx).toBeCloseTo(5);
        expect(result.entities[0].vy).toBeCloseTo(-5);
    });

    it('interpolates matched projectiles by id', () => {
        const projectileA = makeProjectile({ id: 'b1', x: 0, y: 0 });
        const projectileB = makeProjectile({ id: 'b1', x: 100, y: 0 });
        const a = makeSnapshot({}, [projectileA]);
        const b = makeSnapshot({}, [projectileB]);
        const result = lerpPositionSnapshot(a, b, 0.5);
        expect(result.projectiles[0].x).toBeCloseTo(50);
    });

    it('copies new projectiles (no prior id) directly from b', () => {
        const projectileB = makeProjectile({ id: 'new', x: 42, y: 7, vx: 20, vy: 4 });
        const a = makeSnapshot({}, []);
        const b = makeSnapshot({}, [projectileB]);
        const result = lerpPositionSnapshot(a, b, 0.5);
        expect(result.projectiles[0].x).toBe(42);
        expect(result.projectiles[0].y).toBe(7);
    });

    it('uses tick from b', () => {
        const a = makeSnapshot({});
        const b = makeSnapshot({}, [], 99);
        const result = lerpPositionSnapshot(a, b, 0.5);
        expect(result.tick).toBe(99);
    });
});

describe('resolveEntityRenderPose', () => {
    it('returns authoritative pose when no interpolated positions are provided', () => {
        const entity = { x: 1, y: 2, angle: 0.5, vx: 0, vy: 0 };
        expect(resolveEntityRenderPose(entity, 0, null)).toEqual({
            x: 1,
            y: 2,
            angle: 0.5,
            vx: 0,
            vy: 0
        });
    });

    it('uses interpolated pose when snapshot has the slot', () => {
        const entity = { x: 1, y: 2, angle: 0.5, vx: 0, vy: 0 };
        const positions: PositionSnapshot = {
            tick: 1,
            entities: { 0: { x: 50, y: 60, angle: 1.5, vx: 2, vy: 3 } },
            projectiles: []
        };
        expect(resolveEntityRenderPose(entity, 0, positions)).toEqual({
            x: 50,
            y: 60,
            angle: 1.5,
            vx: 2,
            vy: 3
        });
    });

    it('falls back to authoritative pose when snapshot omits the slot', () => {
        const entity = { x: 1, y: 2, angle: 0.5, vx: 0, vy: 0 };
        const positions: PositionSnapshot = { tick: 1, entities: {}, projectiles: [] };
        expect(resolveEntityRenderPose(entity, 0, positions)).toMatchObject({ x: 1, y: 2 });
    });
});

describe('resolveProjectileRenderPos', () => {
    it('returns authoritative position when no interpolated positions are provided', () => {
        const projectile = { id: 'b1', x: 10, y: 20 };
        expect(resolveProjectileRenderPos(projectile, null)).toEqual({ x: 10, y: 20 });
    });

    it('uses interpolated position when snapshot contains the projectile id', () => {
        const projectile = { id: 'b1', x: 10, y: 20 };
        const positions: PositionSnapshot = {
            tick: 1,
            entities: {},
            projectiles: [{ id: 'b1', x: 99, y: 88, vx: 0, vy: 0 }]
        };
        expect(resolveProjectileRenderPos(projectile, positions)).toEqual({ x: 99, y: 88 });
    });

    it('falls back to authoritative position when snapshot omits the projectile id', () => {
        const projectile = { id: 'missing', x: 10, y: 20 };
        const positions: PositionSnapshot = {
            tick: 1,
            entities: {},
            projectiles: [{ id: 'b1', x: 99, y: 88, vx: 0, vy: 0 }]
        };
        expect(resolveProjectileRenderPos(projectile, positions)).toEqual({ x: 10, y: 20 });
    });
});

describe('createRenderPositionsRef', () => {
    it('starts empty and accepts in-place updates without changing object identity', () => {
        const ref = createRenderPositionsRef();
        expect(ref.current).toBeNull();

        const positions: PositionSnapshot = { tick: 1, entities: {}, projectiles: [] };
        ref.current = positions;
        expect(ref.current).toBe(positions);

        ref.current = null;
        expect(ref.current).toBeNull();
    });
});

describe('shouldPushRenderSnapshot', () => {
    it('returns false when prev is null', () => {
        expect(shouldPushRenderSnapshot(null, { tick: 1 })).toBe(false);
    });

    it('returns false when tick is unchanged', () => {
        expect(shouldPushRenderSnapshot({ tick: 5 }, { tick: 5 })).toBe(false);
    });

    it('returns true when tick advances', () => {
        expect(shouldPushRenderSnapshot({ tick: 5 }, { tick: 6 })).toBe(true);
    });
});

describe('resolveLerpStartSnapshot', () => {
    const fallback = makeSnapshot({ 0: makeEntity({ x: 0, y: 0 }) }, [], 1);
    const previousB = makeSnapshot({ 0: makeEntity({ x: 100, y: 0 }) }, [], 2);
    const onScreen = makeSnapshot({ 0: makeEntity({ x: 40, y: 0 }) }, [], 2);

    it('prefers the pose currently on screen to avoid snap-back', () => {
        expect(resolveLerpStartSnapshot(onScreen, previousB, fallback)).toBe(onScreen);
    });

    it('falls back to previous B when nothing is on screen yet', () => {
        expect(resolveLerpStartSnapshot(null, previousB, fallback)).toBe(previousB);
    });

    it('falls back to previous authoritative extract when no B exists', () => {
        expect(resolveLerpStartSnapshot(null, null, fallback)).toBe(fallback);
    });
});

describe('extrapolatePositionSnapshot', () => {
    it('coasts by per-tick velocity scaled to wall time', () => {
        const snap = makeSnapshot({ 0: makeEntity({ x: 0, y: 0, vx: 10, vy: -4 }) }, [], 1);
        const result = extrapolatePositionSnapshot(snap, 50, 50);
        expect(result.entities[0].x).toBeCloseTo(10);
        expect(result.entities[0].y).toBeCloseTo(-4);
    });

    it('extrapolates projectiles', () => {
        const snap = makeSnapshot({}, [makeProjectile({ id: 'p1', x: 0, y: 0, vx: 5, vy: 0 })], 1);
        const result = extrapolatePositionSnapshot(snap, 25, 50);
        expect(result.projectiles[0].x).toBeCloseTo(2.5);
    });

    it('wraps coasted positions on a toroidal world', () => {
        const snap = makeSnapshot({ 0: makeEntity({ x: 90, y: 10, vx: 20, vy: 0 }) }, [], 1);
        const result = extrapolatePositionSnapshot(snap, 50, 50, { width: 100, height: 100 });
        expect(result.entities[0].x).toBeCloseTo(10);
    });
});

describe('lerpPositionSnapshot toroidal', () => {
    it('takes the short path across the world wrap', () => {
        const a = makeSnapshot({ 0: makeEntity({ x: 90, y: 50 }) });
        const b = makeSnapshot({ 0: makeEntity({ x: 10, y: 50 }) });
        const mid = lerpPositionSnapshot(a, b, 0.5, { width: 100, height: 100 });
        // Short path 90 → 10 is +20, midpoint 0 — not 50 across the long way
        expect(mid.entities[0].x).toBeCloseTo(0);
        expect(mid.entities[0].y).toBeCloseTo(50);
    });
});

describe('sampleRenderSnapshot', () => {
    it('lerps within the tick window', () => {
        const a = { state: makeSnapshot({ 0: makeEntity({ x: 0, y: 0 }) }), time: 0 };
        const b = { state: makeSnapshot({ 0: makeEntity({ x: 100, y: 0 }) }), time: 1000 };
        const { snapshot, t } = sampleRenderSnapshot(a, b, 1025, 50);
        expect(t).toBeCloseTo(0.5);
        expect(snapshot.entities[0].x).toBeCloseTo(50);
    });

    it('extrapolates when the next tick is late', () => {
        const a = { state: makeSnapshot({ 0: makeEntity({ x: 0, y: 0 }) }), time: 0 };
        const b = {
            state: makeSnapshot({ 0: makeEntity({ x: 100, y: 0, vx: 10, vy: 0 }) }),
            time: 1000
        };
        const { snapshot, t } = sampleRenderSnapshot(a, b, 1100, 50);
        expect(t).toBe(1);
        // 50ms overdue after the lerp window → 1 tick of coasting
        expect(snapshot.entities[0].x).toBeCloseTo(110);
    });
});

describe('advanceRenderSnapshots', () => {
    it('retargets B during a burst without resetting the lerp start', () => {
        const a = { state: makeSnapshot({ 0: makeEntity({ x: 0, y: 0 }) }), time: 1000 };
        const b = { state: makeSnapshot({ 0: makeEntity({ x: 10, y: 0 }) }), time: 1000 };
        const next = makeSnapshot({ 0: makeEntity({ x: 50, y: 0 }) }, [], 3);
        const advanced = advanceRenderSnapshots({
            prevA: a,
            prevB: b,
            currentRender: null,
            fallbackPrev: a.state,
            next,
            now: 1010,
            tickMs: 50
        });
        expect(advanced.a).toBe(a);
        expect(advanced.b.time).toBe(1000);
        expect(advanced.b.state.entities[0].x).toBe(50);
    });

    it('injects new projectiles into A from prevB during a burst', () => {
        const a = { state: makeSnapshot({ 0: makeEntity({ x: 0, y: 0 }) }), time: 1000 };
        const b = {
            state: makeSnapshot(
                { 0: makeEntity({ x: 10, y: 0 }) },
                [makeProjectile({ id: 'b1', x: 30, y: 0, vx: 20, vy: 0 })],
                2
            ),
            time: 1000
        };
        const next = makeSnapshot(
            { 0: makeEntity({ x: 50, y: 0 }) },
            [makeProjectile({ id: 'b1', x: 50, y: 0, vx: 20, vy: 0 })],
            3
        );
        const advanced = advanceRenderSnapshots({
            prevA: a,
            prevB: b,
            currentRender: null,
            fallbackPrev: a.state,
            next,
            now: 1010,
            tickMs: 50
        });
        expect(advanced.a.state.projectiles).toEqual([
            makeProjectile({ id: 'b1', x: 30, y: 0, vx: 20, vy: 0 })
        ]);
        expect(advanced.b.state.projectiles[0].x).toBe(50);
    });

    it('seeds new projectiles into A at next pose when prevB lacks them during a burst', () => {
        const a = { state: makeSnapshot({ 0: makeEntity({ x: 0, y: 0 }) }), time: 1000 };
        const b = { state: makeSnapshot({ 0: makeEntity({ x: 10, y: 0 }) }), time: 1000 };
        const next = makeSnapshot(
            { 0: makeEntity({ x: 50, y: 0 }) },
            [makeProjectile({ id: 'b1', x: 60, y: 10, vx: 20, vy: 4 })],
            3
        );
        const advanced = advanceRenderSnapshots({
            prevA: a,
            prevB: b,
            currentRender: null,
            fallbackPrev: a.state,
            next,
            now: 1010,
            tickMs: 50
        });
        expect(advanced.a.state.projectiles).toEqual([
            makeProjectile({ id: 'b1', x: 60, y: 10, vx: 20, vy: 4 })
        ]);
    });

    it('starts a fresh lerp outside the burst window', () => {
        const a = { state: makeSnapshot({ 0: makeEntity({ x: 0, y: 0 }) }), time: 1000 };
        const b = { state: makeSnapshot({ 0: makeEntity({ x: 10, y: 0 }) }), time: 1000 };
        const onScreen = makeSnapshot({ 0: makeEntity({ x: 8, y: 0 }) });
        const next = makeSnapshot({ 0: makeEntity({ x: 50, y: 0 }) }, [], 3);
        const advanced = advanceRenderSnapshots({
            prevA: a,
            prevB: b,
            currentRender: onScreen,
            fallbackPrev: a.state,
            next,
            now: 1060,
            tickMs: 50
        });
        expect(advanced.a.state).toBe(onScreen);
        expect(advanced.b.time).toBe(1060);
        expect(advanced.b.state.entities[0].x).toBe(50);
    });
});
