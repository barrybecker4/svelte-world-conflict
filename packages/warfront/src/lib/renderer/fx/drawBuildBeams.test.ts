import { describe, expect, it } from 'vitest';
import { Graphics } from 'pixi.js';
import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import type { UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';
import { drawBuildBeams } from '#lib/renderer/fx/combatFx.js';
import type { VisionGrid } from '#lib/game/simulation/map/vision.js';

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
        ...partial
    };
    state.units[unit.id] = unit;
    return unit;
}

describe('drawBuildBeams', () => {
    it('does not throw under fog when assisting a unit', () => {
        const state = makeTestState(1);
        const damaged = addUnit(state, { owner: 0, type: 'tank', x: 300, y: 300 });
        const engineer = addUnit(state, { owner: 0, type: 'engineer', x: 305, y: 305 });
        engineer.orders = [{ kind: 'assist', x: damaged.x, y: damaged.y, targetId: damaged.id }];
        engineer.path = null;

        const vision: VisionGrid = {
            cols: state.arena.cols,
            rows: state.arena.rows,
            visible: new Uint8Array(state.arena.cols * state.arena.rows)
        };

        const g = new Graphics();
        expect(() =>
            drawBuildBeams(g, state, {
                fogOn: true,
                vision,
                localSlot: 0,
                iconMode: false,
                nowSec: 1,
                resolvePos: (_id, x, y) => ({ x, y })
            })
        ).not.toThrow();
    });
});
