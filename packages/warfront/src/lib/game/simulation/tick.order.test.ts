import { describe, expect, it } from 'vitest';
import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import type { UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { simulateTick } from '#lib/game/simulation/tick.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';

function addUnit(
    state: WarfrontState,
    partial: Partial<UnitState> & Pick<UnitState, 'owner' | 'type' | 'x' | 'y'>
): UnitState {
    const unit: UnitState = {
        id: `u_${state.nextEntityId++}`,
        heading: 0,
        hp: UNIT_TYPES[partial.type].maxHp,
        path: null,
        orders: [],
        targetId: null,
        fireCooldown: 0,
        scanCooldown: 0,
        holdFire: false,
        ...partial
    };
    state.units[unit.id] = unit;
    return unit;
}

describe('simulateTick order', () => {
    it('transitions countdown to playing when remaining ticks hit zero', () => {
        const state = makeTestState(2);
        state.phase = 'countdown';
        state.countdownTicksRemaining = 1;
        const tickBefore = state.tick;

        simulateTick(state);

        expect(state.phase).toBe('playing');
        expect(state.countdownTicksRemaining).toBe(0);
        expect(state.tick).toBe(tickBefore + 1);
    });

    it('only advances tick when not playing', () => {
        const state = makeTestState(2);
        state.phase = 'finished';
        const tickBefore = state.tick;
        const massBefore = state.economies[0]!.mass;

        simulateTick(state);

        expect(state.tick).toBe(tickBefore + 1);
        expect(state.economies[0]!.mass).toBe(massBefore);
    });

    it('rebuilds spatial hash after movement so same-tick AoE hits new positions', () => {
        const state = makeTestState(2);
        state.phase = 'playing';
        state.countdownTicksRemaining = 0;
        state.gameplaySettings.gameSpeed = 1;

        // Clear starting units so movement is deterministic.
        state.units = {};
        const victim = addUnit(state, { owner: 0, type: 'scout', x: 64, y: 64 });
        // Far destination in another spatial bucket (bucket size 128).
        victim.path = [{ x: 400, y: 64 }];
        victim.orders = [{ kind: 'move', x: 400, y: 64 }];

        // Shell lands where the scout will be after this tick's movement.
        // Speed is high enough at 1× that one tick covers tens of px; run enough ticks
        // with a projectile that detonates at the scout's current position each time
        // is awkward — instead drop a zero-flight shell at the post-move position.
        const speed = UNIT_TYPES.scout.speed * 0.1;
        const expectedX = Math.min(400, 64 + speed);
        state.projectiles.push({
            id: 'p_test',
            owner: 1,
            x: expectedX,
            y: 64,
            startX: expectedX,
            startY: 64,
            targetX: expectedX,
            targetY: 64,
            damage: 50,
            aoe: 40,
            ticksElapsed: 0,
            ticksTotal: 0.01,
            style: 'shell'
        });

        const hpBefore = victim.hp;
        simulateTick(state);

        expect(victim.x).toBeGreaterThan(64);
        expect(victim.hp).toBeLessThan(hpBefore);
    });
});
