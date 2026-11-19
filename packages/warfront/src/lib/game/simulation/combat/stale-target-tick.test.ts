import { describe, expect, it } from 'vitest';
import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import type { UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { reduceWarfront } from '#lib/game/actions/reduce.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';

function makePlayingState(playerCount = 2): WarfrontState {
    const state = makeTestState(playerCount);
    state.phase = 'playing';
    state.countdownTicksRemaining = 0;
    return state;
}

function addTank(state: WarfrontState, owner: number, id: string, x: number, y: number): UnitState {
    const def = UNIT_TYPES.tank;
    const tank: UnitState = {
        id,
        owner,
        type: 'tank',
        x,
        y,
        heading: 0,
        hp: def.maxHp,
        orders: [],
        path: null,
        targetId: null,
        fireCooldown: 0,
        scanCooldown: 0
    };
    state.units[id] = tank;
    return tank;
}

describe('stale spatial-hash targets', () => {
    it('does not throw when a later unit reacquires a corpse killed earlier in the same tick', () => {
        const state = makePlayingState(2);
        const tankDef = UNIT_TYPES.tank;

        // Two friendly tanks, sorted so u_a steps before u_b. Both idle in range of one scout.
        const scoutX = 400;
        const scoutY = 400;
        addTank(state, 0, 'u_a', scoutX + 40, scoutY);
        addTank(state, 0, 'u_b', scoutX + 50, scoutY);

        const scoutId = 'u_victim';
        state.units[scoutId] = {
            id: scoutId,
            owner: 1,
            type: 'scout',
            x: scoutX,
            y: scoutY,
            heading: 0,
            // One tank shot kills it; the second tank must reacquire mid-tick.
            hp: tankDef.weaponDamage,
            orders: [],
            path: null,
            targetId: null,
            fireCooldown: 0,
            scanCooldown: 0
        };

        expect(() => {
            reduceWarfront(state, { type: 'tickFrame' });
        }).not.toThrow();

        expect(state.units[scoutId]).toBeUndefined();
    });

    it('finishes an HQ kill when a clustered army focus-fires through the elimination cascade', () => {
        const state = makePlayingState(2);
        const hq = Object.values(state.structures).find(s => s.owner === 1 && s.type === 'hq')!;
        hq.hp = UNIT_TYPES.tank.weaponDamage;

        // Pack of idle tanks inside acquire range (bare weaponRange, not + structure radius).
        const standOff = UNIT_TYPES.tank.weaponRange - 20;
        for (let i = 0; i < 8; i++) {
            const angle = (Math.PI * 2 * i) / 8;
            addTank(
                state,
                0,
                `u_focus_${i}`,
                hq.x + Math.cos(angle) * standOff,
                hq.y + Math.sin(angle) * standOff
            );
        }

        expect(() => {
            for (let i = 0; i < 5; i++) {
                reduceWarfront(state, { type: 'tickFrame' });
                if (state.phase === 'finished') break;
            }
        }).not.toThrow();

        expect(state.structures[hq.id]).toBeUndefined();
        expect(state.players[1]!.eliminated).toBe(true);
        expect(state.phase).toBe('finished');
        expect(state.winnerId).toBe(0);
        expect(state.explosions.some(e => e.size === 'large')).toBe(true);
    });
});
