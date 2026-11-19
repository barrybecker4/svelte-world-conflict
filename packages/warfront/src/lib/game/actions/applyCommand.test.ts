import { describe, expect, it } from 'vitest';
import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import type { UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { applyCommand } from '#lib/game/actions/commanderOrders.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';

function makePlayingState(): WarfrontState {
    const state = makeTestState(2);
    state.phase = 'playing';
    state.countdownTicksRemaining = 0;
    return state;
}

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

describe('applyCommand', () => {
    it('rejects attack when the target id is missing', () => {
        const state = makePlayingState();
        const tank = addUnit(state, { owner: 0, type: 'tank', x: 200, y: 200 });

        applyCommand(
            state,
            0,
            [tank.id],
            { kind: 'attack', x: 300, y: 300, targetId: 'missing-target' },
            false
        );

        expect(tank.orders).toHaveLength(0);
    });

    it('rejects attack on an allied target', () => {
        const state = makePlayingState();
        state.players[0]!.teamId = 0;
        state.players[1]!.teamId = 0;
        const tank = addUnit(state, { owner: 0, type: 'tank', x: 200, y: 200 });
        const ally = addUnit(state, { owner: 1, type: 'scout', x: 220, y: 200 });

        applyCommand(
            state,
            0,
            [tank.id],
            { kind: 'attack', x: ally.x, y: ally.y, targetId: ally.id },
            false
        );

        expect(tank.orders).toHaveLength(0);
    });

    it('allows build on allied structures and rejects enemy structures', () => {
        const state = makePlayingState();
        state.players[0]!.teamId = 0;
        state.players[1]!.teamId = 0;
        const eng = addUnit(state, { owner: 0, type: 'engineer', x: 200, y: 200 });
        const allyHq = Object.values(state.structures).find(s => s.owner === 1 && s.type === 'hq')!;
        allyHq.buildProgress = 0.5;

        applyCommand(
            state,
            0,
            [eng.id],
            { kind: 'build', x: allyHq.x, y: allyHq.y, targetId: allyHq.id },
            false
        );
        expect(eng.orders[0]?.kind).toBe('build');

        eng.orders = [];
        state.players[1]!.teamId = 1;
        const enemyHq = allyHq;
        applyCommand(
            state,
            0,
            [eng.id],
            { kind: 'build', x: enemyHq.x, y: enemyHq.y, targetId: enemyHq.id },
            false
        );
        expect(eng.orders).toHaveLength(0);
    });

    it('does not repath units already attack-moving to the same objective', () => {
        const state = makePlayingState();
        const tank = addUnit(state, { owner: 0, type: 'tank', x: 200, y: 200 });

        applyCommand(state, 0, [tank.id], { kind: 'attackMove', x: 800, y: 600 }, false);
        const firstPath = tank.path;
        expect(tank.orders[0]?.kind).toBe('attackMove');
        expect(firstPath).not.toBeNull();

        applyCommand(state, 0, [tank.id], { kind: 'attackMove', x: 810, y: 590 }, false);
        expect(tank.path).toBe(firstPath);
        expect(tank.orders[0]).toEqual({ kind: 'attackMove', x: expect.any(Number), y: expect.any(Number) });
    });
});
