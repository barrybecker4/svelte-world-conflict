import { describe, expect, it } from 'vitest';
import {
    EXTRACTION_UPGRADE_MULTIPLIER,
    POWER_UPGRADE_MULTIPLIER
} from '#lib/game/constants/researchProjects.js';
import {
    canContinueResearch,
    canStartResearch,
    economyUpgradeForStructure,
    hasResearch,
    isEconomyUpgradeActive,
    prereqsMet,
    researchCompleteToast
} from '#lib/game/constants/researchEligibility.js';
import {
    effectiveUnitStats,
    hpTopUpForUnit,
    researchMultiplier
} from '#lib/game/research/researchEffects.js';
import {
    TECH_TREE_NODE_HEIGHT,
    TECH_TREE_NODE_WIDTH,
    calculateTechTreeLayout
} from '#lib/game/ui/research/techTreeLayout.js';
import { clipEdgeBetweenNodeBoxes, techTreeEdges } from '#lib/game/ui/research/techTreeEdges.js';
import { reduceWarfront } from '#lib/game/actions/reduce.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';
import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import type { StructureState } from '#lib/game/entities/gameTypes.js';

const NODE_HALF_W = TECH_TREE_NODE_WIDTH / 2;
const NODE_HALF_H = TECH_TREE_NODE_HEIGHT / 2;

function pointInsideNodeBox(
    px: number,
    py: number,
    cx: number,
    cy: number,
    epsilon = 1e-6
): boolean {
    return Math.abs(px - cx) < NODE_HALF_W - epsilon && Math.abs(py - cy) < NODE_HALF_H - epsilon;
}

describe('economy research helpers', () => {
    it('maps extractors and power plants to their upgrades', () => {
        expect(economyUpgradeForStructure('extractor')).toBe('improvedExtraction');
        expect(economyUpgradeForStructure('powerPlant')).toBe('efficientPower');
        expect(economyUpgradeForStructure('factory')).toBeNull();
    });

    it('detects unlocked economy upgrades', () => {
        expect(isEconomyUpgradeActive([], 'extractor')).toBe(false);
        expect(isEconomyUpgradeActive(['improvedExtraction'], 'extractor')).toBe(true);
        expect(isEconomyUpgradeActive(new Set(['efficientPower']), 'powerPlant')).toBe(true);
        expect(isEconomyUpgradeActive(['improvedExtraction'], 'powerPlant')).toBe(false);
    });

    it('uses 1.5x income multipliers', () => {
        expect(EXTRACTION_UPGRADE_MULTIPLIER).toBe(1.5);
        expect(POWER_UPGRADE_MULTIPLIER).toBe(1.5);
    });

    it('builds research-complete toast copy from project defs', () => {
        expect(researchCompleteToast('improvedExtraction')).toEqual({
            title: 'Improved Extraction complete',
            message: 'All Mass Extractors produce 50% more mass income permanently.'
        });
        expect(researchCompleteToast('efficientPower').title).toBe('Efficient Power complete');
    });
});

describe('canStartResearch / OR prerequisites', () => {
    it('allows root projects', () => {
        expect(canStartResearch([], 'landHealth1')).toBe(true);
        expect(canStartResearch([], 'improvedExtraction')).toBe(true);
    });

    it('requires any one parent for heavyVehicles', () => {
        expect(canStartResearch([], 'heavyVehicles')).toBe(false);
        expect(canStartResearch(['landHealth2'], 'heavyVehicles')).toBe(true);
        expect(canStartResearch(['landDamage2'], 'heavyVehicles')).toBe(true);
        expect(prereqsMet(['landHealth2'], 'heavyVehicles')).toBe(true);
    });

    it('blocks advancedArtillery until advancedDefense is unlocked', () => {
        expect(canStartResearch([], 'advancedArtillery')).toBe(false);
        expect(canStartResearch(['advancedDefense'], 'advancedArtillery')).toBe(true);
    });

    it('canContinueResearch shares canStartResearch gates', () => {
        expect(canContinueResearch).toBe(canStartResearch);
    });

    it('blocks already-unlocked projects from starting', () => {
        expect(canStartResearch(['landHealth1'], 'landHealth1')).toBe(false);
        expect(hasResearch(['landHealth1'], 'landHealth1')).toBe(true);
    });

    it('canContinueResearch matches prereqs while not unlocked', () => {
        expect(canContinueResearch(['landDamage1'], 'weaponRange')).toBe(true);
        expect(canContinueResearch(['weaponRange'], 'weaponRange')).toBe(false);
    });
});

describe('research effects', () => {
    it('stacks land health multipliers and tops up HP delta', () => {
        expect(researchMultiplier(['landHealth1'], 'landHealth')).toBeCloseTo(1.1);
        expect(researchMultiplier(['landHealth1', 'landHealth2'], 'landHealth')).toBeCloseTo(1.1 * 1.15);
        const gain = hpTopUpForUnit('tank', [], ['landHealth1']);
        expect(gain).toBeCloseTo(160 * 0.1);
    });

    it('does not apply land combat research to experimental units', () => {
        const unlocked = ['landHealth1', 'landDamage1'] as const;
        const plasma = effectiveUnitStats('plasmaEngine', unlocked);
        expect(plasma.maxHp).toBe(1500);
        expect(plasma.weaponDamage).toBe(85);
        const infernal = effectiveUnitStats('infernalHowitzer', unlocked);
        expect(infernal.maxHp).toBe(1900);
        expect(infernal.weaponDamage).toBe(100);
        const storm = effectiveUnitStats('stormColossus', unlocked);
        expect(storm.maxHp).toBe(2400);
        expect(storm.weaponDamage).toBe(130);
    });
});

describe('experimental unlocks', () => {
    it('requires heavyVehicles before experimental projects', () => {
        expect(canStartResearch([], 'plasmaEngine')).toBe(false);
        expect(canStartResearch(['heavyVehicles'], 'plasmaEngine')).toBe(true);
        expect(canStartResearch(['heavyVehicles'], 'infernalHowitzer')).toBe(true);
        expect(canStartResearch(['heavyVehicles'], 'stormColossus')).toBe(true);
    });
});

describe('tech tree layout', () => {
    it('places all projects and draws OR edges', () => {
        const nodes = calculateTechTreeLayout();
        expect(nodes.length).toBeGreaterThan(15);
        const edges = techTreeEdges(nodes);
        expect(edges.some(e => e.toId === 'heavyVehicles' && e.fromId === 'landHealth2')).toBe(true);
        expect(edges.some(e => e.toId === 'heavyVehicles' && e.fromId === 'landDamage2')).toBe(true);
    });

    it('clips horizontal edges to node box borders', () => {
        const seg = clipEdgeBetweenNodeBoxes({ x: 0, y: 0 }, { x: 220, y: 0 });
        expect(seg.from.x).toBeCloseTo(NODE_HALF_W);
        expect(seg.from.y).toBeCloseTo(0);
        expect(seg.to.x).toBeCloseTo(220 - NODE_HALF_W);
        expect(seg.to.y).toBeCloseTo(0);
    });

    it('completes layout without throwing (cycle guard keeps levels finite)', () => {
        expect(() => calculateTechTreeLayout()).not.toThrow();
        const nodes = calculateTechTreeLayout();
        expect(nodes.every(n => Number.isFinite(n.level))).toBe(true);
    });

    it('keeps edge endpoints outside node half-extents', () => {
        const nodes = calculateTechTreeLayout();
        const byId = new Map(nodes.map(n => [n.project.id, n]));
        for (const edge of techTreeEdges(nodes)) {
            const parent = byId.get(edge.fromId)!;
            const child = byId.get(edge.toId)!;
            expect(pointInsideNodeBox(edge.fromX, edge.fromY, parent.x, parent.y)).toBe(false);
            expect(pointInsideNodeBox(edge.toX, edge.toY, child.x, child.y)).toBe(false);
            expect(pointInsideNodeBox(edge.fromX, edge.fromY, child.x, child.y)).toBe(false);
            expect(pointInsideNodeBox(edge.toX, edge.toY, parent.x, parent.y)).toBe(false);
        }
    });
});

describe('setResearchProject collective active set', () => {
    function addPlant(state: ReturnType<typeof makeTestState>, id: string) {
        const hq = Object.values(state.structures).find(s => s.type === 'hq')!;
        const plant: StructureState = {
            id,
            owner: 0,
            type: 'researchPlant',
            x: hq.x + 80,
            y: hq.y,
            hp: STRUCTURE_TYPES.researchPlant.maxHp,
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
        state.structures[id] = plant;
        return plant;
    }

    it('activates and deactivates projects without clearing progress', () => {
        const state = makeTestState(1);
        state.phase = 'playing';
        addPlant(state, 's_plant');
        state.research[0]!.unlocked = ['improvedExtraction', 'efficientPower'];

        reduceWarfront(state, {
            type: 'setResearchProject',
            slotIndex: 0,
            projectId: 'landDamage1',
            active: true
        });
        expect(state.research[0]!.active).toEqual(['landDamage1']);

        state.research[0]!.progress.landDamage1 = 0.4;
        reduceWarfront(state, {
            type: 'setResearchProject',
            slotIndex: 0,
            projectId: 'landDamage1',
            active: false
        });
        expect(state.research[0]!.active).toEqual([]);
        expect(state.research[0]!.progress.landDamage1).toBe(0.4);

        reduceWarfront(state, {
            type: 'setResearchProject',
            slotIndex: 0,
            projectId: 'landDamage1',
            active: true
        });
        expect(state.research[0]!.active).toEqual(['landDamage1']);
    });

    it('rejects activation without a Research Plant', () => {
        const state = makeTestState(1);
        state.phase = 'playing';

        reduceWarfront(state, {
            type: 'setResearchProject',
            slotIndex: 0,
            projectId: 'landHealth1',
            active: true
        });
        expect(state.research[0]!.active).toEqual([]);
    });

    it('assigns landDamage1 after economy unlocks', () => {
        const state = makeTestState(1);
        state.phase = 'playing';
        state.research[0]!.unlocked = ['improvedExtraction', 'efficientPower'];
        addPlant(state, 's_idle');

        expect(canStartResearch(state.research[0]!.unlocked, 'landDamage1')).toBe(true);

        reduceWarfront(state, {
            type: 'setResearchProject',
            slotIndex: 0,
            projectId: 'landDamage1',
            active: true
        });
        expect(state.research[0]!.active).toEqual(['landDamage1']);
    });
});
