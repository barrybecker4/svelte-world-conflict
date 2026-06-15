import { describe, expect, it } from 'vitest';
import { extrapolateByVelocity, lerpTankBattleState } from './snapshotInterpolation';
import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { BulletState, TankBattleState, TankState } from '$lib/game/entities/gameTypes';

const NEUTRAL_INPUT = {
    rotateLeft: false,
    rotateRight: false,
    thrustForward: false,
    thrustReverse: false,
    fire: false
};

function makeTank(overrides: Partial<TankState> = {}): TankState {
    return {
        slotIndex: 0,
        x: 0,
        y: 0,
        angle: 0,
        vx: 0,
        vy: 0,
        health: 100,
        maxHealth: 100,
        alive: true,
        input: NEUTRAL_INPUT,
        hasActiveBullet: false,
        firePressed: false,
        ...overrides
    };
}

function makeBullet(overrides: Partial<BulletState> = {}): BulletState {
    return { id: 'b1', x: 0, y: 0, vx: 1, vy: 0, ownerId: 0, age: 0, ...overrides };
}

function makeState(
    tanks: Record<number, TankState>,
    bullets: BulletState[] = []
): TankBattleState {
    return {
        gameId: 'g1',
        phase: 'playing',
        gameplaySettings: { bulletDamage: 10, tankSpeed: 2, bulletSpeed: 5 },
        mapId: 'map1',
        arenaWidth: 800,
        arenaHeight: 600,
        players: [],
        tanks,
        walls: [],
        bullets,
        eliminated: [],
        tick: 0,
        lastTickAt: 0,
        nextBulletId: 0
    };
}

describe('lerpTankBattleState', () => {
    it('interpolates tank position at t=0.5', () => {
        const a = makeState({ 0: makeTank({ x: 0, y: 0 }) });
        const b = makeState({ 0: makeTank({ x: 100, y: 200 }) });
        const result = lerpTankBattleState(a, b, 0.5);
        expect(result.tanks[0].x).toBeCloseTo(50);
        expect(result.tanks[0].y).toBeCloseTo(100);
    });

    it('at t=0 returns position from a', () => {
        const a = makeState({ 0: makeTank({ x: 10, y: 20 }) });
        const b = makeState({ 0: makeTank({ x: 100, y: 200 }) });
        const result = lerpTankBattleState(a, b, 0);
        expect(result.tanks[0].x).toBeCloseTo(10);
        expect(result.tanks[0].y).toBeCloseTo(20);
    });

    it('at t=1 returns position from b', () => {
        const a = makeState({ 0: makeTank({ x: 10, y: 20 }) });
        const b = makeState({ 0: makeTank({ x: 100, y: 200 }) });
        const result = lerpTankBattleState(a, b, 1);
        expect(result.tanks[0].x).toBeCloseTo(100);
        expect(result.tanks[0].y).toBeCloseTo(200);
    });

    it('skips dead tanks — copies b directly without interpolating', () => {
        const a = makeState({ 0: makeTank({ x: 0, y: 0, alive: false }) });
        const b = makeState({ 0: makeTank({ x: 100, y: 200, alive: false }) });
        const result = lerpTankBattleState(a, b, 0.5);
        expect(result.tanks[0].x).toBe(100);
        expect(result.tanks[0].y).toBe(200);
    });

    it('copies tank from b when a has no matching slot', () => {
        const a = makeState({});
        const b = makeState({ 0: makeTank({ x: 50, y: 50 }) });
        const result = lerpTankBattleState(a, b, 0.5);
        expect(result.tanks[0].x).toBe(50);
        expect(result.tanks[0].y).toBe(50);
    });

    it('interpolates angle taking the short path across the ±π boundary', () => {
        // Angles 3.0 and -3.0 are nearly ±π — short path is ~0.28 rad, long path is ~6.0 rad
        const a = makeState({ 0: makeTank({ angle: 3.0 }) });
        const b = makeState({ 0: makeTank({ angle: -3.0 }) });
        const result = lerpTankBattleState(a, b, 0.5);
        // Short-path midpoint should be near ±π, not near 0
        const angle = result.tanks[0].angle;
        expect(Math.abs(angle)).toBeGreaterThan(Math.PI / 2);
    });

    it('interpolates velocity', () => {
        const a = makeState({ 0: makeTank({ vx: 0, vy: 0 }) });
        const b = makeState({ 0: makeTank({ vx: 10, vy: -10 }) });
        const result = lerpTankBattleState(a, b, 0.5);
        expect(result.tanks[0].vx).toBeCloseTo(5);
        expect(result.tanks[0].vy).toBeCloseTo(-5);
    });

    it('uses non-positional fields from b', () => {
        const a = makeState({ 0: makeTank({ health: 80 }) });
        const b = makeState({ 0: makeTank({ health: 60 }) });
        const result = lerpTankBattleState(a, b, 0.5);
        expect(result.tanks[0].health).toBe(60);
    });

    it('interpolates matched bullets by id', () => {
        const bulletA = makeBullet({ id: 'b1', x: 0, y: 0 });
        const bulletB = makeBullet({ id: 'b1', x: 100, y: 0 });
        const a = makeState({}, [bulletA]);
        const b = makeState({}, [bulletB]);
        const result = lerpTankBattleState(a, b, 0.5);
        expect(result.bullets[0].x).toBeCloseTo(50);
    });

    it('copies new bullets (no prior id) directly from b', () => {
        const bulletB = makeBullet({ id: 'new', x: 42, y: 7 });
        const a = makeState({}, []);
        const b = makeState({}, [bulletB]);
        const result = lerpTankBattleState(a, b, 0.5);
        expect(result.bullets[0].x).toBe(42);
        expect(result.bullets[0].y).toBe(7);
    });

    it('uses top-level fields from b (e.g. tick, phase)', () => {
        const a = makeState({});
        const b = { ...makeState({}), tick: 99, phase: 'finished' as const };
        const result = lerpTankBattleState(a, b, 0.5);
        expect(result.tick).toBe(99);
        expect(result.phase).toBe('finished');
    });
});

describe('extrapolateByVelocity', () => {
    const TICK_MS = TANK_BATTLE_CONSTANTS.TICK_MS;

    it('returns state unchanged when elapsedMs is 0', () => {
        const state = makeState({ 0: makeTank({ x: 100, vx: 7 }) });
        expect(extrapolateByVelocity(state, 0)).toBe(state);
    });

    it('returns state unchanged when all tanks have zero velocity', () => {
        const state = makeState({ 0: makeTank({ x: 50, vx: 0, vy: 0 }) });
        expect(extrapolateByVelocity(state, TICK_MS)).toBe(state);
    });

    it('advances tank by velocity × 1 tick', () => {
        const state = makeState({ 0: makeTank({ x: 100, y: 50, vx: 7, vy: 0 }) });
        const result = extrapolateByVelocity(state, TICK_MS);
        expect(result.tanks[0].x).toBeCloseTo(107);
        expect(result.tanks[0].y).toBeCloseTo(50);
    });

    it('advances in both axes', () => {
        const state = makeState({ 0: makeTank({ x: 0, y: 0, vx: 4, vy: 3 }) });
        const result = extrapolateByVelocity(state, TICK_MS);
        expect(result.tanks[0].x).toBeCloseTo(4);
        expect(result.tanks[0].y).toBeCloseTo(3);
    });

    it('skips dead tanks', () => {
        const state = makeState({ 0: makeTank({ x: 0, vx: 7, alive: false }) });
        const result = extrapolateByVelocity(state, TICK_MS);
        expect(result.tanks[0].x).toBe(0);
    });

    it('caps extrapolation at 3 ticks (150 ms)', () => {
        const state = makeState({ 0: makeTank({ x: 0, vx: 7 }) });
        const result = extrapolateByVelocity(state, 1000); // far beyond cap
        expect(result.tanks[0].x).toBeCloseTo(21); // 7 × 3 ticks
    });

    it('clamps x to arena width', () => {
        const state = makeState({ 0: makeTank({ x: 798, vx: 10 }) });
        const result = extrapolateByVelocity(state, TICK_MS);
        expect(result.tanks[0].x).toBeLessThanOrEqual(800);
    });

    it('clamps y to arena height', () => {
        const state = makeState({ 0: makeTank({ y: 598, vy: 10 }) });
        const result = extrapolateByVelocity(state, TICK_MS);
        expect(result.tanks[0].y).toBeLessThanOrEqual(600);
    });

    it('extrapolates all tanks independently', () => {
        const state = makeState({
            0: makeTank({ x: 0, vx: 7, vy: 0 }),
            1: makeTank({ slotIndex: 1, y: 0, vx: 0, vy: 5 })
        });
        const result = extrapolateByVelocity(state, TICK_MS);
        expect(result.tanks[0].x).toBeCloseTo(7);
        expect(result.tanks[1].y).toBeCloseTo(5);
    });
});
