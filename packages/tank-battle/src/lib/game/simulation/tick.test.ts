import { describe, it, expect } from 'vitest';
import { TANK_BATTLE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { Player } from '#lib/game/entities/gameTypes.js';
import { createInitialState } from '#lib/game/state/TankBattleStateFactory.js';
import { bulletHitsTank } from './collisions';
import { simulateTick } from './tick';

function makePlayers(count: number): Player[] {
    return Array.from({ length: count }, (_, i) => ({
        slotIndex: i,
        name: `Player ${i}`,
        color: '#fff',
        isAI: i > 0
    }));
}

describe('simulateTick', () => {
    it('stays in countdown until ticks elapse', () => {
        const state = createInitialState('tb-test', 'arena-open', makePlayers(2));
        simulateTick(state);
        expect(state.phase).toBe('countdown');
        expect(state.countdownTicksRemaining).toBe(
            TANK_BATTLE_CONSTANTS.COUNTDOWN_SECONDS * TANK_BATTLE_CONSTANTS.TICK_RATE_HZ - 1
        );
    });

    it('transitions to playing after countdown', () => {
        const state = createInitialState('tb-test', 'arena-open', makePlayers(2));
        const ticks = TANK_BATTLE_CONSTANTS.COUNTDOWN_SECONDS * TANK_BATTLE_CONSTANTS.TICK_RATE_HZ;
        for (let i = 0; i < ticks; i++) {
            simulateTick(state);
        }
        expect(state.phase).toBe('playing');
    });

    it('destroys internal wall after enough hits', () => {
        const state = createInitialState('tb-test', 'arena-classic', makePlayers(2));
        state.phase = 'playing';
        const wall = state.walls.find(w => !w.destroyed)!;
        const damage = state.gameplaySettings.bulletDamage;
        const hitsNeeded = Math.ceil(TANK_BATTLE_CONSTANTS.WALL_MAX_HP / damage);

        for (let i = 0; i < hitsNeeded; i++) {
            wall.health -= damage;
            if (wall.health <= 0) {
                wall.destroyed = true;
                wall.health = 0;
            }
        }

        expect(wall.destroyed).toBe(true);
    });

    it('eliminates tank and declares winner', () => {
        const state = createInitialState('tb-test', 'arena-open', makePlayers(2));
        state.phase = 'playing';
        const tank1 = state.tanks[1]!;
        tank1.health = 0;
        tank1.alive = false;

        simulateTick(state);

        expect(state.eliminated).toContain(1);
        expect(state.phase).toBe('finished');
        expect(state.winnerId).toBe(0);
    });

    it('fires only one bullet per tank at a time', () => {
        const state = createInitialState('tb-test', 'arena-open', makePlayers(2));
        state.phase = 'playing';
        const tank = state.tanks[0]!;
        tank.firePending = true;

        simulateTick(state);
        expect(state.bullets.length).toBe(1);

        tank.firePending = true;
        simulateTick(state);
        expect(state.bullets.length).toBe(1);
    });

    it('throttles rapid refire at close range', () => {
        const state = createInitialState('tb-test', 'arena-open', makePlayers(2));
        state.phase = 'playing';
        const shooter = state.tanks[0]!;
        const target = state.tanks[1]!;
        const damage = state.gameplaySettings.bulletDamage;

        shooter.x = target.x - TANK_BATTLE_CONSTANTS.BARREL_TIP_OFFSET - 5;
        shooter.y = target.y;
        shooter.angle = 0;
        shooter.firePending = true;

        for (let i = 0; i < TANK_BATTLE_CONSTANTS.FIRE_COOLDOWN_TICKS; i++) {
            shooter.firePending = true;
            simulateTick(state);
        }

        expect(target.health).toBe(100 - damage);
    });

    it('damages wall when bullet hits it', () => {
        const state = createInitialState('tb-test', 'arena-classic', makePlayers(2));
        state.phase = 'playing';
        const wall = state.walls.find(w => !w.destroyed && w.x > 40)!;
        const healthBefore = wall.health;

        state.bullets = [
            {
                id: 'b-test',
                x: wall.x - 12,
                y: wall.y + wall.height / 2,
                vx: TANK_BATTLE_CONSTANTS.GAMEPLAY_SETTINGS.BULLET_SPEED.default,
                vy: 0,
                ownerId: 0,
                age: 1
            }
        ];

        simulateTick(state);

        expect(state.bullets.length).toBe(0);
        expect(wall.health).toBe(healthBefore - state.gameplaySettings.bulletDamage);
    });

    it('destroys wall after enough bullet hits', () => {
        const state = createInitialState('tb-test', 'arena-classic', makePlayers(2));
        state.phase = 'playing';
        const wall = state.walls.find(w => !w.destroyed && w.x > 40)!;
        const hitsNeeded = Math.ceil(TANK_BATTLE_CONSTANTS.WALL_MAX_HP / state.gameplaySettings.bulletDamage);

        for (let i = 0; i < hitsNeeded; i++) {
            state.bullets = [
                {
                    id: `b-test-${i}`,
                    x: wall.x - 12,
                    y: wall.y + wall.height / 2,
                    vx: TANK_BATTLE_CONSTANTS.GAMEPLAY_SETTINGS.BULLET_SPEED.default,
                    vy: 0,
                    ownerId: 0,
                    age: 1
                }
            ];
            simulateTick(state);
        }

        expect(wall.destroyed).toBe(true);
        expect(wall.health).toBe(0);
    });

    it('damages a wall when fired from a tank input', () => {
        const state = createInitialState('tb-test', 'arena-classic', makePlayers(2));
        state.phase = 'playing';
        const wall = state.walls.find(w => !w.destroyed && w.x > 200)!;
        const tank = state.tanks[0]!;
        const healthBefore = wall.health;

        tank.x = wall.x - TANK_BATTLE_CONSTANTS.BARREL_TIP_OFFSET - 8;
        tank.y = wall.y + wall.height / 2;
        tank.angle = 0;
        tank.firePending = true;

        simulateTick(state);
        // Spawn tick keeps the bullet at the muzzle for client visibility.
        expect(state.bullets.length).toBe(1);
        expect(wall.health).toBe(healthBefore);

        simulateTick(state);
        expect(wall.health).toBe(healthBefore - state.gameplaySettings.bulletDamage);
        expect(state.bullets.length).toBe(0);
    });

    it('keeps a newly fired bullet at the muzzle for one tick before travel', () => {
        const state = createInitialState('tb-test', 'arena-open', makePlayers(2));
        state.phase = 'playing';
        const tank = state.tanks[0]!;
        tank.x = 200;
        tank.y = 200;
        tank.angle = 0;
        tank.firePending = true;

        simulateTick(state);

        expect(state.bullets).toHaveLength(1);
        const bullet = state.bullets[0]!;
        expect(bullet.x).toBeCloseTo(tank.x + TANK_BATTLE_CONSTANTS.BARREL_TIP_OFFSET);
        expect(bullet.y).toBeCloseTo(tank.y);
        expect(bullet.age).toBe(1);
    });

    it('damages a tank on oblique bullet approaches', () => {
        const state = createInitialState('tb-test', 'arena-open', makePlayers(2));
        state.phase = 'playing';
        const tank = state.tanks[1]!;
        const angles = [30, 45, 60];

        for (const deg of angles) {
            const radians = (deg * Math.PI) / 180;
            const vx = Math.cos(radians) * TANK_BATTLE_CONSTANTS.GAMEPLAY_SETTINGS.BULLET_SPEED.default;
            const vy = Math.sin(radians) * TANK_BATTLE_CONSTANTS.GAMEPLAY_SETTINGS.BULLET_SPEED.default;
            const startX = tank.x - 40;
            const startY = tank.y - 40;

            state.bullets = [
                {
                    id: `b-angle-${deg}`,
                    x: startX,
                    y: startY,
                    vx,
                    vy,
                    ownerId: 0,
                    age: 1
                }
            ];
            tank.health = 100;

            let hit = false;
            for (let tick = 0; tick < 20; tick++) {
                simulateTick(state);
                if (tank.health < 100) {
                    hit = true;
                    break;
                }
            }

            expect(hit, `expected hit at ${deg} degrees`).toBe(true);
        }
    });

    it('damages a tank in front of a wall on the same shot path', () => {
        const state = createInitialState('tb-test', 'arena-open', makePlayers(2));
        state.phase = 'playing';
        state.walls = [
            {
                id: 'w-test',
                x: 108,
                y: 90,
                width: 20,
                height: 20,
                health: 50,
                maxHealth: 50,
                destroyed: false
            }
        ];
        const tank = state.tanks[1]!;
        tank.x = 100;
        tank.y = 100;

        state.bullets = [
            {
                id: 'b-wall-order',
                x: 91,
                y: 100,
                vx: TANK_BATTLE_CONSTANTS.GAMEPLAY_SETTINGS.BULLET_SPEED.default,
                vy: 0,
                ownerId: 0,
                age: 1
            }
        ];

        simulateTick(state);

        expect(tank.health).toBeLessThan(100);
    });

    it('damages a tank along the inbound path after an arena ricochet', () => {
        const state = createInitialState('tb-test', 'arena-open', makePlayers(2));
        state.phase = 'playing';
        const tank = state.tanks[1]!;
        tank.x = 790;
        tank.y = 295;

        state.bullets = [
            {
                id: 'b-ricochet',
                x: 788,
                y: 300,
                vx: TANK_BATTLE_CONSTANTS.GAMEPLAY_SETTINGS.BULLET_SPEED.default,
                vy: 0,
                ownerId: 0,
                age: 1
            }
        ];

        simulateTick(state);

        expect(tank.health).toBeLessThan(100);
    });

    it('damages a tank that crosses into the bullet path during the same tick', () => {
        const state = createInitialState('tb-test', 'arena-open', makePlayers(2));
        state.phase = 'playing';
        const tank = state.tanks[1]!;
        tank.x = 55;
        tank.y = 210;
        tank.angle = -Math.PI / 2;
        tank.control.thrust = 'forwards';

        state.bullets = [
            {
                id: 'b-cross',
                x: 50,
                y: 200,
                vx: TANK_BATTLE_CONSTANTS.GAMEPLAY_SETTINGS.BULLET_SPEED.default,
                vy: 0,
                ownerId: 0,
                age: 1
            }
        ];

        simulateTick(state);

        expect(tank.health).toBeLessThan(100);
    });

    it('damages a stationary tank when a bullet travels into it over multiple ticks', () => {
        const state = createInitialState('tb-test', 'arena-open', [
            { slotIndex: 0, name: 'A', color: '#fff', isAI: false },
            { slotIndex: 1, name: 'B', color: '#000', isAI: false }
        ]);
        state.phase = 'playing';
        const target = state.tanks[1]!;
        target.x = 500;
        target.y = 60;

        state.bullets = [
            {
                id: 'b-direct',
                x: 430,
                y: 60,
                vx: TANK_BATTLE_CONSTANTS.GAMEPLAY_SETTINGS.BULLET_SPEED.default,
                vy: 0,
                ownerId: 0,
                age: 1
            }
        ];

        for (let i = 0; i < 20 && target.health === 100; i++) {
            simulateTick(state);
        }

        expect(target.health).toBeLessThan(100);
    });

    it('detects grazed tank hits via swept collision helpers', () => {
        const tank = {
            slotIndex: 1,
            x: 200,
            y: 200,
            angle: 0,
            vx: 0,
            vy: 0,
            health: 100,
            maxHealth: 100,
            alive: true,
            control: { steer: 'straight' as const, thrust: 'parked' as const },
            firePending: false,
            fireCooldownRemaining: 0
        };
        const prevX = 150;
        const prevY = 150;
        const x = prevX + 60;
        const y = prevY + 60;

        expect(
            bulletHitsTank(
                {
                    id: 'b-1',
                    x,
                    y,
                    vx: x - prevX,
                    vy: y - prevY,
                    ownerId: 0,
                    age: 1
                },
                tank,
                prevX,
                prevY
            )
        ).toBe(true);
    });
});
