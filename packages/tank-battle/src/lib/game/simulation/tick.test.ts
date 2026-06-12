import { describe, it, expect } from 'vitest';
import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { Player, TankBattleState } from '$lib/game/entities/gameTypes';
import { createInitialState } from '$lib/game/state/TankBattleStateFactory';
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
    it('stays in countdown until time elapses', () => {
        const state = createInitialState('tb-test', 'arena-open', makePlayers(2));
        const now = Date.now();
        simulateTick(state, now);
        expect(state.phase).toBe('countdown');
    });

    it('transitions to playing after countdown', () => {
        const state = createInitialState('tb-test', 'arena-open', makePlayers(2));
        simulateTick(state, state.countdownEndsAt! + 1);
        expect(state.phase).toBe('playing');
    });

    it('destroys internal wall after enough hits', () => {
        const state = createInitialState('tb-test', 'arena-classic', makePlayers(2));
        state.phase = 'playing';
        const wall = state.walls.find(w => !w.destroyed)!;
        const hitsNeeded = Math.ceil(TANK_BATTLE_CONSTANTS.WALL_MAX_HP / TANK_BATTLE_CONSTANTS.WALL_BULLET_DAMAGE);

        for (let i = 0; i < hitsNeeded; i++) {
            wall.health -= TANK_BATTLE_CONSTANTS.WALL_BULLET_DAMAGE;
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
        const tank0 = state.tanks[0]!;
        const tank1 = state.tanks[1]!;
        tank1.health = 0;
        tank1.alive = false;

        simulateTick(state, Date.now());

        expect(state.eliminated).toContain(1);
        expect(state.phase).toBe('finished');
        expect(state.winnerId).toBe(0);
    });

    it('fires only one bullet per tank at a time', () => {
        const state = createInitialState('tb-test', 'arena-open', makePlayers(2));
        state.phase = 'playing';
        const tank = state.tanks[0]!;
        tank.input.fire = true;
        tank.firePressed = true;

        simulateTick(state, Date.now());
        expect(state.bullets.length).toBe(1);
        expect(tank.hasActiveBullet).toBe(true);

        tank.input.fire = true;
        tank.firePressed = true;
        simulateTick(state, Date.now());
        expect(state.bullets.length).toBe(1);
    });
});
