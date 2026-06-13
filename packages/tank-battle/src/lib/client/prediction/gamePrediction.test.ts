import { describe, expect, it } from 'vitest';
import type { TankBattleState } from '$lib/game/entities/gameTypes';
import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
import {
    applyLocalInputPrediction,
    buildDisplayState,
    cloneBattleState,
    mergeAuthoritativeIntoPredicted,
    reconcilePredictedState,
    resetPredictedFromAuthoritative,
    shouldBlendPredictedPose
} from '$lib/client/prediction/gamePrediction';

function makeState(overrides: Partial<TankBattleState['tanks'][0]> = {}): TankBattleState {
    return {
        gameId: 'tb-test',
        phase: 'playing',
        mapId: 'arena-classic',
        arenaWidth: 800,
        arenaHeight: 600,
        players: [{ slotIndex: 0, name: 'Human', color: '#fff', isAI: false }],
        tanks: {
            0: {
                slotIndex: 0,
                x: 100,
                y: 100,
                angle: 0,
                vx: 0,
                vy: 0,
                health: 100,
                maxHealth: 100,
                alive: true,
                input: {
                    rotateLeft: false,
                    rotateRight: false,
                    thrustForward: false,
                    thrustReverse: false,
                    fire: false
                },
                hasActiveBullet: false,
                firePressed: false,
                ...overrides
            }
        },
        walls: [],
        bullets: [],
        eliminated: [],
        tick: 1,
        lastTickAt: Date.now(),
        nextBulletId: 1
    };
}

describe('cloneBattleState', () => {
    it('deep-clones battle state', () => {
        const state = makeState({ x: 50 });
        const clone = cloneBattleState(state);
        clone.tanks[0]!.x = 999;
        expect(state.tanks[0]?.x).toBe(50);
    });
});

describe('shouldBlendPredictedPose', () => {
    it('accepts small pose drift', () => {
        expect(shouldBlendPredictedPose(5, 0.2)).toBe(true);
    });

    it('rejects large pose drift', () => {
        expect(shouldBlendPredictedPose(50, 0.2)).toBe(false);
    });
});

describe('applyLocalInputPrediction', () => {
    it('simulates thrust input for alive tank during play', () => {
        const predicted = makeState();
        applyLocalInputPrediction(
            predicted,
            0,
            {
                rotateLeft: false,
                rotateRight: false,
                thrustForward: true,
                thrustReverse: false,
                fire: false
            },
            Date.now()
        );

        expect(predicted.tanks[0]?.input.thrustForward).toBe(true);
        expect(predicted.tanks[0]?.x).toBeGreaterThan(100);
    });

    it('spawns a predicted bullet aligned with the local turret angle', () => {
        const predicted = makeState({ angle: Math.PI / 2, hasActiveBullet: false });
        applyLocalInputPrediction(
            predicted,
            0,
            {
                rotateLeft: false,
                rotateRight: false,
                thrustForward: false,
                thrustReverse: false,
                fire: true
            },
            Date.now()
        );

        const bullet = predicted.bullets.find(b => b.ownerId === 0);
        expect(bullet).toBeDefined();
        expect(bullet?.vx).toBeCloseTo(0, 5);
        expect(bullet?.vy).toBeCloseTo(TANK_BATTLE_CONSTANTS.BULLET_SPEED, 5);
    });

    it('advances local bullets each prediction tick', () => {
        const predicted = makeState();
        predicted.bullets = [
            {
                id: 'b-local',
                x: 10,
                y: 10,
                vx: 2,
                vy: 0,
                ownerId: 0,
                age: 1
            }
        ];

        applyLocalInputPrediction(
            predicted,
            0,
            {
                rotateLeft: false,
                rotateRight: false,
                thrustForward: false,
                thrustReverse: false,
                fire: false
            },
            Date.now()
        );

        expect(predicted.bullets[0]?.x).toBe(12);
        expect(predicted.bullets[0]?.age).toBe(2);
    });

    it('no-ops when tank is dead', () => {
        const predicted = makeState({ alive: false });
        const beforeTick = predicted.tick;

        applyLocalInputPrediction(
            predicted,
            0,
            {
                rotateLeft: false,
                rotateRight: false,
                thrustForward: true,
                thrustReverse: false,
                fire: false
            },
            Date.now()
        );

        expect(predicted.tick).toBe(beforeTick);
    });

    it('no-ops outside playing phase', () => {
        const predicted = makeState();
        predicted.phase = 'countdown';
        const beforeTick = predicted.tick;

        applyLocalInputPrediction(
            predicted,
            0,
            {
                rotateLeft: false,
                rotateRight: false,
                thrustForward: true,
                thrustReverse: false,
                fire: false
            },
            Date.now()
        );

        expect(predicted.tick).toBe(beforeTick);
    });
});

describe('mergeAuthoritativeIntoPredicted', () => {
    it('preserves local predicted pose when moderately ahead of authoritative snapshot', () => {
        const authoritative = makeState({ x: 100, y: 100, angle: 0.1 });
        const predicted = cloneBattleState(authoritative);
        predicted.tanks[0]!.x = 115;
        predicted.tanks[0]!.y = 101;
        predicted.tanks[0]!.angle = 0.12;

        const merged = mergeAuthoritativeIntoPredicted(predicted, authoritative, 0);
        expect(merged.tanks[0]?.x).toBe(115);
        expect(merged.tanks[0]?.y).toBe(101);
        expect(merged.tanks[0]?.angle).toBe(0.12);
        expect(merged.tick).toBe(authoritative.tick);
    });

    it('keeps predicted local bullets instead of the server copy while the shot is active', () => {
        const authoritative = makeState();
        authoritative.bullets = [
            {
                id: 'b-server',
                x: 118,
                y: 100,
                vx: TANK_BATTLE_CONSTANTS.BULLET_SPEED,
                vy: 0,
                ownerId: 0,
                age: 1
            }
        ];
        authoritative.tanks[0]!.hasActiveBullet = true;

        const predicted = cloneBattleState(authoritative);
        predicted.tanks[0]!.angle = Math.PI / 2;
        predicted.bullets = [
            {
                id: 'b-local',
                x: 100,
                y: 118,
                vx: 0,
                vy: TANK_BATTLE_CONSTANTS.BULLET_SPEED,
                ownerId: 0,
                age: 1
            }
        ];

        const merged = mergeAuthoritativeIntoPredicted(predicted, authoritative, 0);
        const bullet = merged.bullets.find(b => b.ownerId === 0);
        expect(bullet?.id).toBe('b-local');
        expect(bullet?.vy).toBeCloseTo(TANK_BATTLE_CONSTANTS.BULLET_SPEED, 5);
    });

    it('drops local bullets once the server shot ends', () => {
        const authoritative = makeState();
        const predicted = cloneBattleState(authoritative);
        predicted.bullets = [
            {
                id: 'b-local',
                x: 100,
                y: 118,
                vx: 0,
                vy: TANK_BATTLE_CONSTANTS.BULLET_SPEED,
                ownerId: 0,
                age: 3
            }
        ];

        const merged = mergeAuthoritativeIntoPredicted(predicted, authoritative, 0);
        expect(merged.bullets.some(b => b.ownerId === 0)).toBe(false);
    });

    it('snaps local tank to authoritative pose on large divergence', () => {
        const authoritative = makeState({ x: 100, y: 100, angle: 0 });
        const predicted = cloneBattleState(authoritative);
        predicted.tanks[0]!.x = 200;
        predicted.tanks[0]!.y = 200;
        predicted.tanks[0]!.angle = 2;

        const merged = mergeAuthoritativeIntoPredicted(predicted, authoritative, 0);
        expect(merged.tanks[0]?.x).toBe(100);
        expect(merged.tanks[0]?.y).toBe(100);
        expect(merged.tanks[0]?.angle).toBe(0);
    });
});

describe('buildDisplayState', () => {
    it('uses predicted local tank pose for display', () => {
        const authoritative = makeState({ x: 100, y: 100, angle: 0 });
        const predicted = cloneBattleState(authoritative);
        predicted.tanks[0]!.x = 200;
        predicted.tanks[0]!.y = 200;
        predicted.tanks[0]!.angle = 2;

        const display = buildDisplayState(predicted, authoritative, 0);
        expect(display.tanks[0]?.x).toBe(200);
        expect(display.tanks[0]?.y).toBe(200);
        expect(display.tanks[0]?.angle).toBe(2);
        expect(display.tick).toBe(authoritative.tick);
    });

    it('uses predicted local bullets for display', () => {
        const authoritative = makeState({ angle: 0 });
        authoritative.bullets = [
            {
                id: 'b-server',
                x: 118,
                y: 100,
                vx: TANK_BATTLE_CONSTANTS.BULLET_SPEED,
                vy: 0,
                ownerId: 0,
                age: 1
            }
        ];
        const predicted = cloneBattleState(authoritative);
        predicted.tanks[0]!.angle = Math.PI / 2;
        predicted.bullets = [
            {
                id: 'b-local',
                x: 100,
                y: 118,
                vx: 0,
                vy: TANK_BATTLE_CONSTANTS.BULLET_SPEED,
                ownerId: 0,
                age: 1
            }
        ];

        const display = buildDisplayState(predicted, authoritative, 0);
        const bullet = display.bullets.find(b => b.ownerId === 0);
        expect(bullet?.id).toBe('b-local');
        expect(bullet?.vy).toBeCloseTo(TANK_BATTLE_CONSTANTS.BULLET_SPEED, 5);
    });

    it('realigns server fallback bullets to the display turret when prediction is missing', () => {
        const authoritative = makeState({ x: 100, y: 100, angle: 0 });
        authoritative.bullets = [
            {
                id: 'b-server',
                x: 118,
                y: 100,
                vx: TANK_BATTLE_CONSTANTS.BULLET_SPEED,
                vy: 0,
                ownerId: 0,
                age: 0
            }
        ];
        const predicted = cloneBattleState(authoritative);
        predicted.tanks[0]!.angle = Math.PI / 2;
        predicted.bullets = [];

        const display = buildDisplayState(predicted, authoritative, 0);
        const bullet = display.bullets.find(b => b.ownerId === 0);
        expect(bullet?.vx).toBeCloseTo(0, 5);
        expect(bullet?.vy).toBeCloseTo(TANK_BATTLE_CONSTANTS.BULLET_SPEED, 5);
    });

    it('returns authoritative state when local slot is null', () => {
        const authoritative = makeState({ x: 100 });
        const predicted = cloneBattleState(authoritative);
        predicted.tanks[0]!.x = 200;

        const display = buildDisplayState(predicted, authoritative, null);
        expect(display.tanks[0]?.x).toBe(100);
    });
});

describe('reconcilePredictedState', () => {
    it('uses predicted local tank pose when close to authoritative snapshot', () => {
        const authoritative = makeState({ x: 100, y: 100, angle: 0.1 });
        const predicted = resetPredictedFromAuthoritative(authoritative);
        predicted.tanks[0]!.x = 103;
        predicted.tanks[0]!.y = 101;
        predicted.tanks[0]!.angle = 0.12;

        const display = reconcilePredictedState(predicted, authoritative, 0);
        expect(display.tanks[0]?.x).toBe(103);
        expect(display.tanks[0]?.y).toBe(101);
        expect(display.tanks[0]?.angle).toBe(0.12);
    });

    it('returns authoritative state when local slot is null', () => {
        const authoritative = makeState({ x: 100 });
        const predicted = cloneBattleState(authoritative);
        predicted.tanks[0]!.x = 200;

        const display = reconcilePredictedState(predicted, authoritative, null);
        expect(display.tanks[0]?.x).toBe(100);
    });

    it('returns authoritative state when local tank is missing', () => {
        const authoritative = makeState({ x: 100 });
        const predicted = cloneBattleState(authoritative);
        delete predicted.tanks[0];

        const display = reconcilePredictedState(predicted, authoritative, 0);
        expect(display.tanks[0]?.x).toBe(100);
    });
});
