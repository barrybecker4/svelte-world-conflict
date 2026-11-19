import { describe, expect, it } from 'vitest';
import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import type { StructureState, UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import {
    BUILD_RANGE_PAD,
    builderSettleRange,
    collectBuildBeamLinks,
    collectBuildPower,
    hasActiveBuildWork,
    isBuilderOnSite
} from '#lib/game/simulation/construction/constructionWork.js';
import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { entityRadius } from '#lib/game/simulation/entityHelpers.js';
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

function addStructure(
    state: WarfrontState,
    partial: Partial<StructureState> & Pick<StructureState, 'owner' | 'type' | 'x' | 'y'>
): StructureState {
    const s: StructureState = {
        id: `s_${state.nextEntityId++}`,
        hp: STRUCTURE_TYPES[partial.type].maxHp,
        buildProgress: 0.4,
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
        shieldQuietTicks: 0,
        ...partial
    };
    state.structures[s.id] = s;
    return s;
}

describe('constructionWork on-site', () => {
    it('settle range includes path-arrival pads', () => {
        const state = makeTestState(1);
        const eng = addUnit(state, { owner: 0, type: 'engineer', x: 0, y: 0 });
        const site = addStructure(state, { owner: 0, type: 'factory', x: 100, y: 100 });
        const expected =
            entityRadius(site) +
            UNIT_TYPES.engineer.radius +
            BUILD_RANGE_PAD +
            WARFRONT_CONSTANTS.ARRIVAL_BASE_DIST +
            WARFRONT_CONSTANTS.CELL_SIZE;
        expect(builderSettleRange(eng, site)).toBe(expected);
    });

    it('isBuilderOnSite is true inside settle range and false outside', () => {
        const state = makeTestState(1);
        const site = addStructure(state, { owner: 0, type: 'powerPlant', x: 200, y: 200 });
        const near = addUnit(state, { owner: 0, type: 'engineer', x: 210, y: 210 });
        const far = addUnit(state, { owner: 0, type: 'engineer', x: 50, y: 50 });
        expect(isBuilderOnSite(near, site)).toBe(true);
        expect(isBuilderOnSite(far, site)).toBe(false);
    });
});

describe('constructionWork shared gates', () => {
    it('power, beams, and hum agree: on-site build counts; pathing and remote do not', () => {
        const state = makeTestState(1);
        const site = addStructure(state, {
            owner: 0,
            type: 'powerPlant',
            x: 200,
            y: 200,
            buildProgress: 0.3
        });

        const onSite = addUnit(state, { owner: 0, type: 'engineer', x: 210, y: 210 });
        onSite.orders = [{ kind: 'build', x: site.x, y: site.y, targetId: site.id }];
        onSite.path = null;

        const pathing = addUnit(state, { owner: 0, type: 'engineer', x: 100, y: 100 });
        pathing.orders = [{ kind: 'build', x: site.x, y: site.y, targetId: site.id }];
        pathing.path = [{ x: 150, y: 150 }];

        const remote = addUnit(state, { owner: 0, type: 'engineer', x: 50, y: 50 });
        remote.orders = [{ kind: 'build', x: site.x, y: site.y, targetId: site.id }];
        remote.path = null;

        const power = collectBuildPower(state, 0);
        const beams = collectBuildBeamLinks(state);

        expect(power.get(site.id)).toBeGreaterThan(0);
        expect(beams.map(l => l.unitId)).toEqual([onSite.id]);
        expect(hasActiveBuildWork(state, 0)).toBe(true);

        // Pathing / remote contribute neither power nor beams.
        expect(beams.some(l => l.unitId === pathing.id || l.unitId === remote.id)).toBe(false);
        // Only on-site engineer power (one engineer).
        expect(power.get(site.id)).toBe(
            UNIT_TYPES.engineer.buildPower
        );
    });

    it('ally assist contributes power to the target owner; beams still draw', () => {
        const state = makeTestState(2);
        state.players[0]!.teamId = 0;
        state.players[1]!.teamId = 0;
        const hq0 = Object.values(state.structures).find(s => s.owner === 0 && s.type === 'hq')!;
        const site = addStructure(state, {
            owner: 0,
            type: 'factory',
            x: hq0.x + 100,
            y: hq0.y,
            buildProgress: 0.5
        });
        const allyEng = addUnit(state, {
            owner: 1,
            type: 'engineer',
            x: site.x + 10,
            y: site.y
        });
        allyEng.orders = [{ kind: 'assist', x: site.x, y: site.y, targetId: site.id }];
        allyEng.path = null;

        expect(collectBuildPower(state, 0).get(site.id)).toBe(UNIT_TYPES.engineer.buildPower);
        expect(collectBuildPower(state, 1).get(site.id)).toBeUndefined();
        expect(collectBuildBeamLinks(state).some(l => l.unitId === allyEng.id)).toBe(true);
        expect(hasActiveBuildWork(state, 1)).toBe(true);
        expect(hasActiveBuildWork(state, 0)).toBe(false);
    });

    it('excludes self-assist and missing targets', () => {
        const state = makeTestState(1);
        const eng = addUnit(state, { owner: 0, type: 'engineer', x: 100, y: 100 });
        eng.orders = [{ kind: 'assist', x: eng.x, y: eng.y, targetId: eng.id }];
        eng.path = null;

        const orphan = addUnit(state, { owner: 0, type: 'engineer', x: 120, y: 120 });
        orphan.orders = [{ kind: 'build', x: 0, y: 0, targetId: 'missing' }];
        orphan.path = null;

        expect(collectBuildPower(state, 0).size).toBe(0);
        expect(collectBuildBeamLinks(state)).toEqual([]);
        expect(hasActiveBuildWork(state, 0)).toBe(false);
    });
});
