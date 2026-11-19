import { describe, expect, it } from 'vitest';
import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import type { StructureState, UnitState } from '#lib/game/entities/gameTypes.js';
import {
    applyDamageToUnit,
    findCoveringShield,
    initializeShieldPool,
    SHIELD_QUIET_TICKS_BEFORE_REGEN,
    stepShields
} from '#lib/game/simulation/combat/damage.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';

function addShield(state: ReturnType<typeof makeTestState>, owner: number, x: number, y: number): StructureState {
    const s: StructureState = {
        id: `s_shield_${state.nextEntityId++}`,
        owner,
        type: 'shieldGenerator',
        x,
        y,
        hp: STRUCTURE_TYPES.shieldGenerator.maxHp,
        buildProgress: 1,
        buildQueue: [],
        production: null,
        autoBuild: [],
        rallyX: null,
        rallyY: null,
        mineId: null,
        targetId: null,
        fireCooldown: 0,
        scanCooldown: 0,
        holdFire: false,
        heading: 0,
        blockedCells: [],
        shieldPool: 0,
        shieldQuietTicks: 0
    };
    initializeShieldPool(s);
    state.structures[s.id] = s;
    return s;
}

function addTank(state: ReturnType<typeof makeTestState>, owner: number, x: number, y: number): UnitState {
    const unit: UnitState = {
        id: `u_tank_${state.nextEntityId++}`,
        owner,
        type: 'tank',
        x,
        y,
        heading: 0,
        hp: UNIT_TYPES.tank.maxHp,
        path: null,
        orders: [],
        targetId: null,
        fireCooldown: 0,
        scanCooldown: 0
    };
    state.units[unit.id] = unit;
    return unit;
}

describe('shield absorb pool', () => {
    it('absorbs damage into the covering generator pool before HP', () => {
        const state = makeTestState(2);
        state.phase = 'playing';
        const hq = Object.values(state.structures).find(s => s.owner === 0 && s.type === 'hq')!;
        const shield = addShield(state, 0, hq.x + 40, hq.y);
        const tank = addTank(state, 0, hq.x + 50, hq.y);
        const poolBefore = shield.shieldPool;
        const hpBefore = tank.hp;

        applyDamageToUnit(state, tank, 100, 1);

        expect(tank.hp).toBe(hpBefore);
        expect(shield.shieldPool).toBe(poolBefore - 100);
        expect(findCoveringShield(state, 0, tank.x, tank.y)?.id).toBe(shield.id);
    });

    it('covers allied units with a teammate shield', () => {
        const state = makeTestState(3);
        state.phase = 'playing';
        state.players[0]!.teamId = 0;
        state.players[1]!.teamId = 0;
        state.players[2]!.teamId = 1;
        const hq0 = Object.values(state.structures).find(s => s.owner === 0 && s.type === 'hq')!;
        const shield = addShield(state, 0, hq0.x + 40, hq0.y);
        const allyTank = addTank(state, 1, hq0.x + 50, hq0.y);
        const poolBefore = shield.shieldPool;
        const hpBefore = allyTank.hp;

        applyDamageToUnit(state, allyTank, 80, 2);

        expect(allyTank.hp).toBe(hpBefore);
        expect(shield.shieldPool).toBe(poolBefore - 80);
        expect(findCoveringShield(state, 1, allyTank.x, allyTank.y)?.id).toBe(shield.id);
    });

    it('regens pool after a quiet period', () => {
        const state = makeTestState(1);
        const hq = Object.values(state.structures).find(s => s.type === 'hq')!;
        const shield = addShield(state, 0, hq.x + 40, hq.y);
        shield.shieldPool = 100;
        shield.shieldQuietTicks = 0;

        for (let i = 0; i <= SHIELD_QUIET_TICKS_BEFORE_REGEN; i++) {
            stepShields(state, 0.1);
        }
        const afterQuiet = shield.shieldPool;
        stepShields(state, 1);
        expect(shield.shieldPool).toBeGreaterThan(afterQuiet);
    });
});
