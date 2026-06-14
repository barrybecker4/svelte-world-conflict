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
import { createInitialState } from '$lib/game/state/TankBattleStateFactory';
import { simulateTick } from '$lib/game/simulation/tick';
import type { TankInput } from '$lib/game/entities/gameTypes';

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

    it('clears hasActiveBullet after client wall hit even when server bullet still exists', () => {
        const authoritative = makeState({ x: 100, y: 100, angle: 0 });
        authoritative.bullets = [
            {
                id: 'b-server',
                x: 200,
                y: 100,
                vx: TANK_BATTLE_CONSTANTS.BULLET_SPEED,
                vy: 0,
                ownerId: 0,
                age: 4
            }
        ];
        authoritative.tanks[0]!.hasActiveBullet = true;

        const predicted = cloneBattleState(authoritative);
        predicted.bullets = [];
        predicted.tanks[0]!.hasActiveBullet = false;

        const merged = mergeAuthoritativeIntoPredicted(predicted, authoritative, 0);

        expect(merged.bullets.some(b => b.ownerId === 0)).toBe(false);
        expect(merged.tanks[0]?.hasActiveBullet).toBe(false);
    });

    it('does not resurrect a bouncing server bullet in display after client wall hit merge', () => {
        const authoritative = makeState({ x: 100, y: 100, angle: 0 });
        authoritative.bullets = [
            {
                id: 'b-server',
                x: 792,
                y: 300,
                vx: -TANK_BATTLE_CONSTANTS.BULLET_SPEED,
                vy: 0,
                ownerId: 0,
                age: 6
            }
        ];
        authoritative.tanks[0]!.hasActiveBullet = true;

        const predicted = cloneBattleState(authoritative);
        predicted.bullets = [];
        predicted.tanks[0]!.hasActiveBullet = false;

        const merged = mergeAuthoritativeIntoPredicted(predicted, authoritative, 0);
        const display = buildDisplayState(merged, authoritative, 0);

        expect(display.bullets.some(b => b.ownerId === 0)).toBe(false);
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

    it('uses predicted local bullets aligned with the display turret', () => {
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
        expect(bullet?.vx).toBeCloseTo(0, 5);
        expect(bullet?.vy).toBeCloseTo(TANK_BATTLE_CONSTANTS.BULLET_SPEED, 5);
    });

    it('aligns young server fallback bullets to the display turret barrel', () => {
        const authoritative = makeState({ x: 100, y: 100, angle: 0 });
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
        predicted.tanks[0]!.hasActiveBullet = true;
        predicted.bullets = [];

        const display = buildDisplayState(predicted, authoritative, 0);
        const bullet = display.bullets.find(b => b.ownerId === 0);
        expect(bullet?.vx).toBeCloseTo(0, 5);
        expect(bullet?.vy).toBeCloseTo(TANK_BATTLE_CONSTANTS.BULLET_SPEED, 5);
        expect(bullet?.x).toBeCloseTo(100, 5);
        expect(bullet?.y).toBeCloseTo(100 + TANK_BATTLE_CONSTANTS.BARREL_TIP_OFFSET, 5);
    });

    it('hides local server bullets after the client shot ends on a wall', () => {
        const authoritative = makeState({ x: 100, y: 100, angle: 0 });
        authoritative.bullets = [
            {
                id: 'b-server',
                x: 200,
                y: 100,
                vx: TANK_BATTLE_CONSTANTS.BULLET_SPEED,
                vy: 0,
                ownerId: 0,
                age: 4
            }
        ];
        authoritative.tanks[0]!.hasActiveBullet = true;

        const predicted = cloneBattleState(authoritative);
        predicted.bullets = [];
        predicted.tanks[0]!.hasActiveBullet = false;

        const display = buildDisplayState(predicted, authoritative, 0);
        expect(display.bullets.some(b => b.ownerId === 0)).toBe(false);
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

const idleInput: TankInput = {
    rotateLeft: false,
    rotateRight: false,
    thrustForward: false,
    thrustReverse: false,
    fire: false
};

describe('server prediction parity', () => {
    it('matches server bullet path for identical inputs over many ticks', () => {
        const server = createInitialState('tb-parity', 'arena-open', [
            { slotIndex: 0, name: 'Human', color: '#fff', isAI: false },
            { slotIndex: 1, name: 'AI', color: '#000', isAI: true }
        ]);
        server.phase = 'playing';
        const predicted = cloneBattleState(server);

        for (let tick = 0; tick < 30; tick++) {
            const input: TankInput =
                tick === 0
                    ? { ...idleInput, fire: true }
                    : tick === 1
                      ? { ...idleInput, fire: true }
                      : idleInput;

            const tank = server.tanks[0]!;
            tank.input = { ...input };
            if (input.fire) tank.firePressed = true;
            simulateTick(server, Date.now());

            applyLocalInputPrediction(predicted, server, 0, input, Date.now());

            const serverBullet = server.bullets.find(b => b.ownerId === 0);
            const predictedBullet = predicted.bullets.find(b => b.ownerId === 0);

            if (!serverBullet && !predictedBullet) continue;

            expect(predictedBullet).toBeDefined();
            expect(serverBullet).toBeDefined();
            expect(predictedBullet!.x).toBeCloseTo(serverBullet!.x, 3);
            expect(predictedBullet!.y).toBeCloseTo(serverBullet!.y, 3);
            expect(predictedBullet!.vx).toBeCloseTo(serverBullet!.vx, 3);
            expect(predictedBullet!.vy).toBeCloseTo(serverBullet!.vy, 3);
            expect(predictedBullet!.age).toBe(serverBullet!.age);
        }
    });

    it('removes local bullet on wall hit without mutating wall health', () => {
        const predicted = createInitialState('tb-wall', 'arena-classic', [
            { slotIndex: 0, name: 'Human', color: '#fff', isAI: false }
        ]);
        predicted.phase = 'playing';
        const wall = predicted.walls.find(w => !w.destroyed && w.x > 40)!;
        const healthBefore = wall.health;

        predicted.bullets = [
            {
                id: 'b-local',
                x: wall.x - 12,
                y: wall.y + wall.height / 2,
                vx: TANK_BATTLE_CONSTANTS.BULLET_SPEED,
                vy: 0,
                ownerId: 0,
                age: 1
            }
        ];
        predicted.tanks[0]!.hasActiveBullet = true;

        applyLocalInputPrediction(predicted, predicted, 0, idleInput, Date.now());

        expect(predicted.bullets.some(b => b.ownerId === 0)).toBe(false);
        expect(wall.health).toBe(healthBefore);
    });

    it('buildDisplayState removes local bullet on wall hit but keeps authoritative wall health', () => {
        const authoritative = createInitialState('tb-wall-display', 'arena-classic', [
            { slotIndex: 0, name: 'Human', color: '#fff', isAI: false }
        ]);
        authoritative.phase = 'playing';
        const wall = authoritative.walls.find(w => !w.destroyed && w.x === 240 && w.y === 40)!;
        const healthBefore = wall.health;
        authoritative.bullets = [
            {
                id: 'b-local',
                x: wall.x - 12,
                y: wall.y + wall.height / 2,
                vx: TANK_BATTLE_CONSTANTS.BULLET_SPEED,
                vy: 0,
                ownerId: 0,
                age: 1
            }
        ];
        authoritative.tanks[0]!.hasActiveBullet = true;

        const predicted = cloneBattleState(authoritative);
        applyLocalInputPrediction(predicted, authoritative, 0, idleInput, Date.now());

        const display = buildDisplayState(predicted, authoritative, 0);

        expect(display.bullets.some(b => b.ownerId === 0)).toBe(false);
        expect(display.walls.find(w => w.id === wall.id)!.health).toBe(healthBefore);
        expect(authoritative.walls.find(w => w.id === wall.id)!.health).toBe(healthBefore);
    });

    it('removes local bullet when it hits an opponent tank during prediction', () => {
        const predicted = createInitialState('tb-tank-hit', 'arena-open', [
            { slotIndex: 0, name: 'Human', color: '#fff', isAI: false },
            { slotIndex: 1, name: 'Other', color: '#000', isAI: false }
        ]);
        predicted.phase = 'playing';
        const target = predicted.tanks[1]!;
        target.x = 200;
        target.y = 300;

        predicted.bullets = [
            {
                id: 'b-local',
                x: 182,
                y: 300,
                vx: TANK_BATTLE_CONSTANTS.BULLET_SPEED,
                vy: 0,
                ownerId: 0,
                age: 1
            }
        ];
        predicted.tanks[0]!.hasActiveBullet = true;

        applyLocalInputPrediction(predicted, predicted, 0, idleInput, Date.now());

        expect(predicted.bullets.some(b => b.ownerId === 0)).toBe(false);
        expect(predicted.tanks[0]?.hasActiveBullet).toBe(false);
    });

    it('merge then display hides a stale bouncing server bullet after client wall hit', () => {
        const server = createInitialState('tb-wall-merge', 'arena-classic', [
            { slotIndex: 0, name: 'Human', color: '#fff', isAI: false }
        ]);
        server.phase = 'playing';
        const wall = server.walls.find(w => !w.destroyed && w.x > 40)!;
        const healthBefore = wall.health;

        const predicted = cloneBattleState(server);
        predicted.bullets = [
            {
                id: 'b-predicted',
                x: wall.x - 12,
                y: wall.y + wall.height / 2,
                vx: TANK_BATTLE_CONSTANTS.BULLET_SPEED,
                vy: 0,
                ownerId: 0,
                age: 2
            }
        ];
        predicted.tanks[0]!.hasActiveBullet = true;
        applyLocalInputPrediction(predicted, server, 0, idleInput, Date.now());

        expect(predicted.bullets.some(b => b.ownerId === 0)).toBe(false);
        expect(predicted.tanks[0]?.hasActiveBullet).toBe(false);
        expect(predicted.walls.find(w => w.id === wall.id)!.health).toBe(healthBefore);

        server.bullets = [
            {
                id: 'b-stale',
                x: wall.x + 4,
                y: wall.y + wall.height / 2,
                vx: -TANK_BATTLE_CONSTANTS.BULLET_SPEED,
                vy: 0,
                ownerId: 0,
                age: 5
            }
        ];
        server.tanks[0]!.hasActiveBullet = true;

        const merged = mergeAuthoritativeIntoPredicted(predicted, server, 0);
        const display = buildDisplayState(merged, server, 0);

        expect(merged.tanks[0]?.hasActiveBullet).toBe(false);
        expect(display.bullets.some(b => b.ownerId === 0)).toBe(false);
        expect(display.walls.find(w => w.id === wall.id)!.health).toBe(healthBefore);
    });

    it('buildDisplayState keeps server-destroyed walls when prediction has not caught up', () => {
        const authoritative = createInitialState('tb-wall-destroyed', 'arena-classic', [
            { slotIndex: 0, name: 'Human', color: '#fff', isAI: false },
            { slotIndex: 1, name: 'Other', color: '#000', isAI: false }
        ]);
        authoritative.phase = 'playing';
        const wall = authoritative.walls.find(w => !w.destroyed && w.x === 240 && w.y === 40)!;
        wall.health = 0;
        wall.destroyed = true;

        const predicted = cloneBattleState(authoritative);
        const predictedWall = predicted.walls.find(w => w.id === wall.id)!;
        predictedWall.health = TANK_BATTLE_CONSTANTS.WALL_MAX_HP;
        predictedWall.destroyed = false;

        const display = buildDisplayState(predicted, authoritative, 0);

        expect(display.walls.find(w => w.id === wall.id)!.destroyed).toBe(true);
        expect(display.walls.find(w => w.id === wall.id)!.health).toBe(0);
    });

    it('mergeAuthoritativeIntoPredicted keeps server-destroyed walls when prediction is stale', () => {
        const server = createInitialState('tb-wall-merge-destroyed', 'arena-classic', [
            { slotIndex: 0, name: 'Human', color: '#fff', isAI: false },
            { slotIndex: 1, name: 'Other', color: '#000', isAI: false }
        ]);
        server.phase = 'playing';
        const wall = server.walls.find(w => !w.destroyed && w.x === 240 && w.y === 40)!;
        wall.health = 0;
        wall.destroyed = true;

        const predicted = cloneBattleState(server);
        const predictedWall = predicted.walls.find(w => w.id === wall.id)!;
        predictedWall.health = TANK_BATTLE_CONSTANTS.WALL_MAX_HP;
        predictedWall.destroyed = false;

        const merged = mergeAuthoritativeIntoPredicted(predicted, server, 0);

        expect(merged.walls.find(w => w.id === wall.id)!.destroyed).toBe(true);
        expect(merged.walls.find(w => w.id === wall.id)!.health).toBe(0);
    });

    it('buildDisplayState shows other-player wall damage from authoritative state', () => {
        const authoritative = createInitialState('tb-wall-other-damage', 'arena-classic', [
            { slotIndex: 0, name: 'Human', color: '#fff', isAI: false },
            { slotIndex: 1, name: 'Other', color: '#000', isAI: false }
        ]);
        authoritative.phase = 'playing';
        const wall = authoritative.walls.find(w => !w.destroyed && w.x === 240 && w.y === 40)!;
        wall.health = TANK_BATTLE_CONSTANTS.WALL_MAX_HP - TANK_BATTLE_CONSTANTS.WALL_BULLET_DAMAGE;

        const predicted = cloneBattleState(authoritative);
        const predictedWall = predicted.walls.find(w => w.id === wall.id)!;
        predictedWall.health = TANK_BATTLE_CONSTANTS.WALL_MAX_HP;
        predictedWall.destroyed = false;

        const display = buildDisplayState(predicted, authoritative, 0);

        expect(display.walls.find(w => w.id === wall.id)!.health).toBe(
            TANK_BATTLE_CONSTANTS.WALL_MAX_HP - TANK_BATTLE_CONSTANTS.WALL_BULLET_DAMAGE
        );
        expect(display.walls.find(w => w.id === wall.id)!.destroyed).toBe(false);
    });

    it('matches server tank path for identical thrust input over many ticks', () => {
        const server = createInitialState('tb-move-parity', 'arena-open', [
            { slotIndex: 0, name: 'Human', color: '#fff', isAI: false },
            { slotIndex: 1, name: 'AI', color: '#000', isAI: true }
        ]);
        server.phase = 'playing';
        const predicted = cloneBattleState(server);

        const thrustInput: TankInput = { ...idleInput, thrustForward: true };

        for (let tick = 0; tick < 20; tick++) {
            const tank = server.tanks[0]!;
            tank.input = { ...thrustInput };
            simulateTick(server, Date.now());

            applyLocalInputPrediction(predicted, server, 0, thrustInput, Date.now());

            expect(predicted.tanks[0]?.x).toBeCloseTo(tank.x, 3);
            expect(predicted.tanks[0]?.y).toBeCloseTo(tank.y, 3);
            expect(predicted.tanks[0]?.angle).toBeCloseTo(tank.angle, 3);
        }
    });

    it('diverges when client predicts more often than the server ticks (key repeat)', () => {
        const server = createInitialState('tb-repeat-parity', 'arena-open', [
            { slotIndex: 0, name: 'Human', color: '#fff', isAI: false },
            { slotIndex: 1, name: 'AI', color: '#000', isAI: true }
        ]);
        server.phase = 'playing';
        const predicted = cloneBattleState(server);

        const thrustInput: TankInput = { ...idleInput, thrustForward: true };
        const tank = server.tanks[0]!;
        tank.input = { ...thrustInput };
        simulateTick(server, Date.now());

        applyLocalInputPrediction(predicted, server, 0, thrustInput, Date.now());
        applyLocalInputPrediction(predicted, server, 0, thrustInput, Date.now());

        const posError = Math.hypot(
            (predicted.tanks[0]?.x ?? 0) - tank.x,
            (predicted.tanks[0]?.y ?? 0) - tank.y
        );
        expect(posError).toBeGreaterThan(TANK_BATTLE_CONSTANTS.TANK_MOVE_SPEED - 1);
    });
});
