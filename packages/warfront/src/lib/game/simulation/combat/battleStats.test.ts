import { describe, expect, it } from 'vitest';
import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import type { StructureState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { applyDamageToStructure, destroyStructure } from '#lib/game/simulation/combat/damage.js';
import { runEconomy } from '#lib/game/simulation/economy/economy.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';

function makePlayingState(playerCount = 2): WarfrontState {
    const state = makeTestState(playerCount);
    state.phase = 'playing';
    state.countdownTicksRemaining = 0;
    return state;
}

function hqOf(state: WarfrontState, owner: number) {
    return Object.values(state.structures).find(s => s.owner === owner && s.type === 'hq')!;
}

function addStructure(
    state: WarfrontState,
    owner: number,
    type: StructureState['type'],
    buildProgress: number
): StructureState {
    const hq = hqOf(state, owner);
    const def = STRUCTURE_TYPES[type];
    const structure: StructureState = {
        id: `s_test_${state.nextEntityId++}`,
        owner,
        type,
        x: hq.x + 120,
        y: hq.y,
        hp: Math.max(1, def.maxHp * buildProgress),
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

describe('battle structure stats', () => {
    it('counts starting forces as built so built/lost totals stay consistent', () => {
        const state = makeTestState(2);
        for (const player of state.players) {
            const units = Object.values(state.units).filter(u => u.owner === player.slotIndex).length;
            const structures = Object.values(state.structures).filter(s => s.owner === player.slotIndex).length;
            expect(units).toBeGreaterThan(0);
            expect(player.unitsBuilt).toBe(units);
            expect(player.structuresBuilt).toBe(structures);
        }
        expect(Object.values(state.structures).filter(s => s.type === 'hq')).toHaveLength(2);
    });

    it('increments structuresBuilt when construction completes', () => {
        const state = makePlayingState(1);
        const player = state.players[0]!;
        const builtBefore = player.structuresBuilt;
        const blueprint = addStructure(state, 0, 'tower', 0);
        const engineer = Object.values(state.units).find(u => u.owner === 0 && u.type === 'engineer')!;
        engineer.path = null;
        engineer.x = blueprint.x;
        engineer.y = blueprint.y;
        engineer.orders = [{ kind: 'build', x: blueprint.x, y: blueprint.y, targetId: blueprint.id }];

        state.economies[0]!.mass = 10_000;
        state.economies[0]!.energy = 10_000;

        for (let i = 0; i < 40; i++) {
            runEconomy(state, 1);
            if (blueprint.buildProgress >= 1) break;
        }

        expect(blueprint.buildProgress).toBe(1);
        expect(player.structuresBuilt).toBe(builtBefore + 1);
    });

    it('counts structuresLost and structuresKilled on destroy', () => {
        const state = makePlayingState(2);
        const tower = addStructure(state, 1, 'tower', 1);

        destroyStructure(state, tower, 0);

        expect(state.structures[tower.id]).toBeUndefined();
        expect(state.players[1]!.structuresLost).toBe(1);
        expect(state.players[0]!.structuresKilled).toBe(1);
        expect(state.players[1]!.structuresKilled).toBe(0);
    });

    it('counts incomplete blueprints as lost/killed', () => {
        const state = makePlayingState(2);
        const blueprint = addStructure(state, 1, 'factory', 0.4);

        destroyStructure(state, blueprint, 0);

        expect(state.players[1]!.structuresLost).toBe(1);
        expect(state.players[0]!.structuresKilled).toBe(1);
    });

    it('credits HQ kill and mop-up structures to the eliminator', () => {
        const state = makePlayingState(2);
        const victim = state.players[1]!;
        const attacker = state.players[0]!;
        addStructure(state, 1, 'tower', 1);
        addStructure(state, 1, 'powerPlant', 1);
        const victimStructuresBefore = Object.values(state.structures).filter(s => s.owner === 1).length;
        const hq = hqOf(state, 1);

        applyDamageToStructure(state, hq, hq.hp, 0);

        expect(victim.eliminated).toBe(true);
        expect(victim.structuresLost).toBe(victimStructuresBefore);
        expect(attacker.structuresKilled).toBe(victimStructuresBefore);
        expect(Object.values(state.structures).some(s => s.owner === 1)).toBe(false);
    });
});
