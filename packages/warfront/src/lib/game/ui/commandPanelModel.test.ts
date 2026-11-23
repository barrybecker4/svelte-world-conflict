import { describe, expect, it } from 'vitest';
import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import type { StructureState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';
import {
    artilleryHoldFireSelection,
    isStructureBuildable,
    producibleUnitsFor,
    structureIncomeLine,
    structureLockInfo,
    structureLockLabel,
    structureLockTooltip
} from '#lib/game/ui/commandPanelModel.js';

function addStructure(state: WarfrontState, owner: number, type: StructureState['type']): StructureState {
    const hq = Object.values(state.structures).find(s => s.owner === owner && s.type === 'hq')!;
    const structure: StructureState = {
        id: `s_${type}_${state.nextEntityId++}`,
        owner,
        type,
        x: hq.x + 100,
        y: hq.y,
        hp: STRUCTURE_TYPES[type].maxHp,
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
    state.structures[structure.id] = structure;
    return structure;
}

describe('producibleUnitsFor', () => {
    it('returns only engineer for HQ', () => {
        const state = makeTestState(1);
        const hq = Object.values(state.structures).find(s => s.type === 'hq')!;
        expect(producibleUnitsFor(hq, new Set())).toEqual(['engineer']);
    });

    it('filters Land Factory units by research unlocks', () => {
        const state = makeTestState(1);
        const factory = addStructure(state, 0, 'factory');
        const locked = producibleUnitsFor(factory, new Set());
        expect(locked).toContain('tank');
        expect(locked).not.toContain('heavyTank');

        const unlocked = producibleUnitsFor(factory, new Set(['heavyVehicles']));
        expect(unlocked).toContain('heavyTank');
        expect(unlocked).toContain('rocketTruck');
        expect(unlocked).not.toContain('plasmaEngine');

        const withPlasma = producibleUnitsFor(factory, new Set(['heavyVehicles', 'plasmaEngine']));
        expect(withPlasma).toContain('plasmaEngine');
        expect(withPlasma).not.toContain('stormColossus');

        const withAll = producibleUnitsFor(
            factory,
            new Set(['heavyVehicles', 'plasmaEngine', 'infernalHowitzer', 'stormColossus'])
        );
        expect(withAll).toContain('infernalHowitzer');
        expect(withAll).toContain('stormColossus');
    });

    it('returns empty for incomplete factories', () => {
        const state = makeTestState(1);
        const factory = addStructure(state, 0, 'factory');
        factory.buildProgress = 0.4;
        expect(producibleUnitsFor(factory, new Set())).toEqual([]);
    });
});

describe('structureIncomeLine', () => {
    it('shows base Mass Extractor income and upgraded rate', () => {
        const state = makeTestState(1);
        const extractor = addStructure(state, 0, 'extractor');
        const base = structureIncomeLine(extractor, state);
        expect(base?.label).toMatch(/mass\/s/);
        expect(base?.upgraded).toBe(false);

        state.research[0]!.unlocked = ['improvedExtraction'];
        const upgraded = structureIncomeLine(extractor, state);
        expect(upgraded?.upgraded).toBe(true);
        expect(upgraded?.boostNote).toContain('Improved Extraction');
    });

    it('shows Power Plant energy income with Efficient Power boost', () => {
        const state = makeTestState(1);
        const plant = addStructure(state, 0, 'powerPlant');
        state.research[0]!.unlocked = ['efficientPower'];
        const line = structureIncomeLine(plant, state);
        expect(line?.label).toMatch(/energy\/s/);
        expect(line?.upgraded).toBe(true);
    });
});

describe('isStructureBuildable', () => {
    it('gates advanced structures on research', () => {
        expect(isStructureBuildable('tower', new Set())).toBe(true);
        expect(isStructureBuildable('heavyTower', new Set())).toBe(false);
        expect(isStructureBuildable('heavyTower', new Set(['advancedDefense']))).toBe(true);
    });
});

describe('structureLockInfo', () => {
    it('returns null for buildable structures', () => {
        expect(structureLockInfo('tower', new Set())).toBeNull();
        expect(structureLockInfo('heavyTower', new Set(['advancedDefense']))).toBeNull();
    });

    it('names the research and its prerequisites when not yet startable', () => {
        const info = structureLockInfo('heavyTower', new Set())!;
        expect(info).toMatchObject({
            projectId: 'advancedDefense',
            status: 'needsPrereq',
            prereqNames: ['Land Health I', 'Vision Range']
        });
        expect(structureLockLabel(info)).toBe('Needs Advanced Defense');
        expect(structureLockTooltip('Heavy Tower', info)).toContain('requires Land Health I or Vision Range first');
    });

    it('reports available when prerequisites are met', () => {
        const info = structureLockInfo('heavyTower', new Set(['landHealth1']))!;
        expect(info.status).toBe('available');
        expect(info.prereqNames).toEqual([]);
        expect(structureLockTooltip('Heavy Tower', info)).toContain('tech tree');
    });

    it('reports researching when the project is active', () => {
        const info = structureLockInfo('heavyArtillery', new Set(['advancedDefense']), new Set(['advancedArtillery']))!;
        expect(info.status).toBe('researching');
        expect(structureLockLabel(info)).toBe('Researching Advanced Artillery');
    });

    it('covers shield generator', () => {
        const info = structureLockInfo('shieldGenerator', new Set())!;
        expect(info.projectName).toBe('Shield Generator');
        expect(info.prereqNames).toEqual(['Structure Health']);
    });
});

describe('artilleryHoldFireSelection', () => {
    it('returns single completed owned artillery', () => {
        const state = makeTestState(1);
        const arty = addStructure(state, 0, 'artillery');
        const sel = artilleryHoldFireSelection(state, new Set([arty.id]), 0);
        expect(sel?.structureIds).toEqual([arty.id]);
        expect(sel?.allHoldFire).toBe(false);
        expect(sel?.counts).toEqual([{ type: 'artillery', name: 'Artillery Emplacement', count: 1 }]);
    });

    it('aggregates multi-select and allHoldFire', () => {
        const state = makeTestState(1);
        const a = addStructure(state, 0, 'artillery');
        const b = addStructure(state, 0, 'heavyArtillery');
        a.holdFire = true;
        b.holdFire = true;
        const sel = artilleryHoldFireSelection(state, new Set([a.id, b.id]), 0);
        expect(sel?.structureIds).toEqual([a.id, b.id]);
        expect(sel?.allHoldFire).toBe(true);
        expect(sel?.counts).toHaveLength(2);
    });

    it('returns null for towers, incomplete, foreign, or mixed with units', () => {
        const state = makeTestState(2);
        const arty = addStructure(state, 0, 'artillery');
        const tower = addStructure(state, 0, 'tower');
        const foreign = addStructure(state, 1, 'artillery');
        const blueprint = addStructure(state, 0, 'artillery');
        blueprint.buildProgress = 0.5;
        const unitId = Object.values(state.units).find(u => u.owner === 0)!.id;

        expect(artilleryHoldFireSelection(state, new Set([tower.id]), 0)).toBeNull();
        expect(artilleryHoldFireSelection(state, new Set([blueprint.id]), 0)).toBeNull();
        expect(artilleryHoldFireSelection(state, new Set([foreign.id]), 0)).toBeNull();
        expect(artilleryHoldFireSelection(state, new Set([arty.id, unitId]), 0)).toBeNull();
        expect(artilleryHoldFireSelection(state, new Set([arty.id, tower.id]), 0)).toBeNull();
    });
});
