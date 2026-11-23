import { describe, expect, it } from 'vitest';
import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { StructureState, UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';
import {
    computeStateUpdateEffects,
    formatCountdownText,
    isLocalBuildHumActive,
    isPlayerSpectating
} from '#lib/client/gameSession/warfrontSession.js';

function addStructure(
    state: WarfrontState,
    owner: number,
    type: StructureState['type'],
    buildProgress: number
): StructureState {
    const hq = Object.values(state.structures).find(s => s.owner === owner && s.type === 'hq')!;
    const structure: StructureState = {
        id: `s_test_${state.nextEntityId++}`,
        owner,
        type,
        x: hq.x + 120,
        y: hq.y,
        hp: STRUCTURE_TYPES[type].maxHp * Math.max(0.1, buildProgress),
        buildProgress,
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

function addEngineer(state: WarfrontState, owner: number, targetId: string, pathing: boolean): UnitState {
    const target = state.structures[targetId]!;
    // On-site: within settle range (~69 for factory). Pathing: far from the site.
    const unit: UnitState = {
        id: `u_eng_${state.nextEntityId++}`,
        owner,
        type: 'engineer',
        x: pathing ? target.x - 200 : target.x + 20,
        y: target.y,
        heading: 0,
        hp: 100,
        path: pathing ? [{ x: target.x, y: target.y }] : null,
        orders: [{ kind: 'build', x: target.x, y: target.y, targetId }],
        targetId: null,
        fireCooldown: 0,
        scanCooldown: 0
    };
    state.units[unit.id] = unit;
    return unit;
}

describe('isLocalBuildHumActive', () => {
    it('is true when a local engineer is on-site building', () => {
        const state = makeTestState(1);
        const blueprint = addStructure(state, 0, 'factory', 0.2);
        addEngineer(state, 0, blueprint.id, false);
        expect(isLocalBuildHumActive(state, 0)).toBe(true);
    });

    it('is false while the engineer is still pathing to the site', () => {
        const state = makeTestState(1);
        const blueprint = addStructure(state, 0, 'factory', 0.2);
        addEngineer(state, 0, blueprint.id, true);
        expect(isLocalBuildHumActive(state, 0)).toBe(false);
    });

    it('is false for enemy engineers', () => {
        const state = makeTestState(2);
        const blueprint = addStructure(state, 1, 'factory', 0.2);
        addEngineer(state, 1, blueprint.id, false);
        expect(isLocalBuildHumActive(state, 0)).toBe(false);
    });
});

describe('computeStateUpdateEffects construction audio', () => {
    it('flags place when a local incomplete structure appears', () => {
        const prev = makeTestState(1);
        const next = structuredClone(prev);
        addStructure(next, 0, 'powerPlant', 0);
        const effects = computeStateUpdateEffects(prev, next, 0);
        expect(effects.playPlaceSound).toBe(true);
        expect(effects.buildHumActive).toBe(false);
    });

    it('flags build hum when a local engineer arrives on-site', () => {
        const prev = makeTestState(1);
        const blueprint = addStructure(prev, 0, 'factory', 0.1);
        const next = structuredClone(prev);
        addEngineer(next, 0, blueprint.id, false);
        const effects = computeStateUpdateEffects(prev, next, 0);
        expect(effects.buildHumActive).toBe(true);
    });

    it('flags queue when a local factory queue grows', () => {
        const prev = makeTestState(1);
        const factory = addStructure(prev, 0, 'factory', 1);
        const next = structuredClone(prev);
        next.structures[factory.id]!.buildQueue = ['tank'];
        const effects = computeStateUpdateEffects(prev, next, 0);
        expect(effects.playQueueSound).toBe(true);
    });

    it('flags research start when a project is activated', () => {
        const prev = makeTestState(1);
        addStructure(prev, 0, 'researchPlant', 1);
        const next = structuredClone(prev);
        next.research[0]!.active = ['heavyVehicles'];
        const effects = computeStateUpdateEffects(prev, next, 0);
        expect(effects.playResearchStartSound).toBe(true);
    });

    it('lists newly unlocked research projects', () => {
        const prev = makeTestState(1);
        const next = structuredClone(prev);
        next.research[0]!.unlocked = ['improvedExtraction', 'efficientPower'];
        const effects = computeStateUpdateEffects(prev, next, 0);
        expect(effects.playResearchCompleteSound).toBe(true);
        expect(effects.newlyUnlockedResearch).toEqual(['improvedExtraction', 'efficientPower']);
    });
});

describe('computeStateUpdateEffects combat and outcome', () => {
    it('flags explosion for newly appeared explosions', () => {
        const prev = makeTestState(1);
        const next = structuredClone(prev);
        next.explosions.push({
            id: 'ex1',
            x: 10,
            y: 10,
            size: 'medium',
            ticksRemaining: 5
        });
        const effects = computeStateUpdateEffects(prev, next, 0);
        expect(effects.playExplosionSound).toBe(true);
        expect(effects.explosionSize).toBe('medium');
    });

    it('flags fire when a new tracer appears on a later tick', () => {
        const prev = makeTestState(1);
        const next = structuredClone(prev);
        next.tick = prev.tick + 1;
        next.tracers.push({
            id: 't1',
            fromX: 0,
            fromY: 0,
            toX: 10,
            toY: 10,
            ticksRemaining: 2,
            style: 'kinetic'
        });
        const effects = computeStateUpdateEffects(prev, next, 0);
        expect(effects.playFireSound).toBe(true);
        expect(effects.playLightningSound).toBe(false);
    });

    it('flags lightning when a Storm Colossus tracer appears', () => {
        const prev = makeTestState(1);
        const next = structuredClone(prev);
        next.tick = prev.tick + 1;
        next.tracers.push({
            id: 't1',
            fromX: 0,
            fromY: 0,
            toX: 10,
            toY: 10,
            ticksRemaining: 4,
            style: 'lightning'
        });
        const effects = computeStateUpdateEffects(prev, next, 0);
        expect(effects.playLightningSound).toBe(true);
        expect(effects.playFireSound).toBe(false);
    });

    it('does not re-fire when the same tracer lingers into a later tick', () => {
        const prev = makeTestState(1);
        prev.tick = 5;
        prev.tracers.push({
            id: 't1',
            fromX: 0,
            fromY: 0,
            toX: 10,
            toY: 10,
            ticksRemaining: 3,
            style: 'lightning'
        });
        const next = structuredClone(prev);
        next.tick = 6;
        next.tracers[0]!.ticksRemaining = 2;
        const effects = computeStateUpdateEffects(prev, next, 0);
        expect(effects.playLightningSound).toBe(false);
        expect(effects.playFireSound).toBe(false);
    });

    it('flags HQ damage warning', () => {
        const prev = makeTestState(1);
        const hq = Object.values(prev.structures).find(s => s.type === 'hq' && s.owner === 0)!;
        const next = structuredClone(prev);
        next.structures[hq.id]!.hp = hq.hp - 10;
        const effects = computeStateUpdateEffects(prev, next, 0);
        expect(effects.playWarningSound).toBe(true);
    });

    it('reports damage to a local non-HQ structure without the HQ warning', () => {
        const prev = makeTestState(2);
        const hq = Object.values(prev.structures).find(s => s.type === 'hq' && s.owner === 0)!;
        prev.structures.mex = { ...structuredClone(hq), id: 'mex', type: 'extractor', x: 900, y: 700 };
        const next = structuredClone(prev);
        next.structures.mex!.hp -= 5;
        const effects = computeStateUpdateEffects(prev, next, 0);
        expect(effects.playWarningSound).toBe(false);
        expect(effects.structureDamage).toEqual({ type: 'extractor', x: 900, y: 700, destroyed: false });
    });

    it('reports a destroyed local structure and ignores enemy losses', () => {
        const prev = makeTestState(2);
        const hq = Object.values(prev.structures).find(s => s.type === 'hq' && s.owner === 0)!;
        prev.structures.mex = { ...structuredClone(hq), id: 'mex', type: 'extractor', x: 900, y: 700 };
        prev.structures.enemyMex = { ...structuredClone(hq), id: 'enemyMex', type: 'extractor', owner: 1 };
        const next = structuredClone(prev);
        delete next.structures.enemyMex;
        expect(computeStateUpdateEffects(prev, next, 0).structureDamage).toBeNull();
        delete next.structures.mex;
        expect(computeStateUpdateEffects(prev, next, 0).structureDamage).toEqual({
            type: 'extractor',
            x: 900,
            y: 700,
            destroyed: true
        });
    });

    it('flags justFinished and justEliminated', () => {
        const prev = makeTestState(2);
        prev.phase = 'playing';
        const next = structuredClone(prev);
        next.phase = 'finished';
        next.players[0]!.eliminated = true;
        const effects = computeStateUpdateEffects(prev, next, 0);
        expect(effects.justFinished).toBe(true);
        expect(effects.justEliminated).toBe(true);
    });
});

describe('formatCountdownText and isPlayerSpectating', () => {
    it('formats countdown seconds and GO!', () => {
        expect(formatCountdownText('playing', 30)).toBe('');
        expect(formatCountdownText('countdown', 0)).toBe('GO!');
        expect(formatCountdownText('countdown', WARFRONT_CONSTANTS.TICK_RATE_HZ * 3)).toBe('3');
    });

    it('detects spectating when the local player is eliminated', () => {
        const state = makeTestState(2);
        expect(isPlayerSpectating(0, state)).toBe(false);
        state.players[0]!.eliminated = true;
        expect(isPlayerSpectating(0, state)).toBe(true);
        expect(isPlayerSpectating(null, state)).toBe(false);
    });
});
