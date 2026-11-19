import { describe, expect, it } from 'vitest';
import {
    createRenderPositionsRef,
    mergeRenderState,
    resolveBulletRenderPos,
    resolveTankRenderPose,
    stateToPositionSnapshot,
    type PositionSnapshot
} from './snapshotInterpolation';
import type { BulletState, TankBattleState, TankState } from '#lib/game/entities/gameTypes.js';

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

describe('stateToPositionSnapshot', () => {
    it('maps tanks and bullets to entities and projectiles', () => {
        const state = {
            tick: 7,
            tanks: { 0: makeTankState({ x: 10, y: 20, angle: 1, vx: 2, vy: 3 }) },
            bullets: [makeBulletState({ id: 'b1', x: 5, y: 6 })]
        } as unknown as TankBattleState;

        expect(stateToPositionSnapshot(state)).toEqual({
            tick: 7,
            entities: { 0: { x: 10, y: 20, angle: 1, vx: 2, vy: 3 } },
            projectiles: [{ id: 'b1', x: 5, y: 6, vx: 1, vy: 0 }]
        });
    });
});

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
            entities: { 0: { x: 50, y: 60, angle: 1.5, vx: 2, vy: 3 } },
            projectiles: []
        };
        expect(resolveTankRenderPose(tank, 0, positions)).toEqual({
            x: 50,
            y: 60,
            angle: 1.5,
            vx: 2,
            vy: 3
        });
    });
});

describe('resolveBulletRenderPos', () => {
    it('uses interpolated position when snapshot contains the bullet id', () => {
        const bullet = makeBulletState();
        const positions: PositionSnapshot = {
            tick: 1,
            entities: {},
            projectiles: [{ id: 'b1', x: 99, y: 88, vx: 0, vy: 0 }]
        };
        expect(resolveBulletRenderPos(bullet, positions)).toEqual({ x: 99, y: 88 });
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
            entities: { 0: { x: 50, y: 60, angle: 1.5, vx: 2, vy: 3 } },
            projectiles: [{ id: 'b1', x: 30, y: 40, vx: 0, vy: 0 }]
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

        const positions: PositionSnapshot = { tick: 1, entities: {}, projectiles: [] };
        ref.current = positions;
        expect(ref.current).toBe(positions);

        ref.current = null;
        expect(ref.current).toBeNull();
    });
});
