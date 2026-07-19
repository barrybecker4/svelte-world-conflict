import { describe, expect, it } from 'vitest';
import {
    EXTRACTION_UPGRADE_MULTIPLIER,
    POWER_UPGRADE_MULTIPLIER,
    canContinueResearch,
    canResearch,
    canStartResearch,
    economyUpgradeForStructure,
    hasResearch,
    isEconomyUpgradeActive,
    prereqsMet,
    researchCompleteToast
} from '$lib/game/constants/researchProjects';
import {
    effectiveUnitStats,
    hpTopUpForUnit,
    researchMultiplier
} from '$lib/game/research/researchEffects';
import { calculateTechTreeLayout, techTreeEdges } from '$lib/game/research/techTreeLayout';
import { pickResearchPlantForProject } from '$lib/game/research/pickResearchPlant';
import { makeTestState } from '$lib/game/state/testStateFactory';
import { STRUCTURE_TYPES } from '$lib/game/constants/structureTypes';
import type { StructureState } from '$lib/game/entities/gameTypes';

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
            message: 'Mass extractors produce 50% more mass.'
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
        expect(canResearch([], 'advancedArtillery')).toBe(false);
        expect(canResearch(['advancedDefense'], 'advancedArtillery')).toBe(true);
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
        const behemoth = effectiveUnitStats('behemoth', ['landHealth1', 'landDamage1']);
        expect(behemoth.maxHp).toBe(2200);
        expect(behemoth.weaponDamage).toBe(95);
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
});

describe('pickResearchPlantForProject', () => {
    function addPlant(state: ReturnType<typeof makeTestState>, id: string, projectId: null | string = null) {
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
            autoBuild: null,
            rallyX: null,
            rallyY: null,
            mineId: null,
            researchProjectId: projectId as StructureState['researchProjectId'],
            targetId: null,
            fireCooldown: 0,
            scanCooldown: 0,
            heading: 0,
            blockedCells: [],
            shieldPool: 0,
            shieldQuietTicks: 0
        };
        state.structures[id] = plant;
        return plant;
    }

    it('prefers idle plant then selected plant', () => {
        const state = makeTestState(1);
        addPlant(state, 's_idle', null);
        addPlant(state, 's_busy', 'landHealth1');
        state.research[0]!.progress.landHealth1 = 0.9;

        expect(pickResearchPlantForProject(state, 0, 'landDamage1', null)).toEqual({
            structureId: 's_idle'
        });
        expect(pickResearchPlantForProject(state, 0, 'landDamage1', 's_busy')).toEqual({
            structureId: 's_busy'
        });
    });

    it('returns noPlant when none exist', () => {
        const state = makeTestState(1);
        expect(pickResearchPlantForProject(state, 0, 'landHealth1', null)).toEqual({
            reason: 'noPlant'
        });
    });
});
