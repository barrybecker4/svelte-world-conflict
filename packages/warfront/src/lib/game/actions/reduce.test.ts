import { describe, expect, it } from 'vitest';
import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import type { StructureState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { reduceWarfront } from '#lib/game/actions/reduce.js';
import { validatePlacement } from '#lib/game/simulation/map/placement.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';

function makePlayingState(playerCount = 2): WarfrontState {
    const state = makeTestState(playerCount);
    state.phase = 'playing';
    state.countdownTicksRemaining = 0;
    return state;
}

function firstUnitOf(state: WarfrontState, owner: number): string {
    return Object.values(state.units).find(u => u.owner === owner)!.id;
}

function hqOf(state: WarfrontState, owner: number) {
    return Object.values(state.structures).find(s => s.owner === owner && s.type === 'hq')!;
}

/** Scan outward from the HQ for a legal build spot. */
function findBuildSpot(state: WarfrontState, type: 'powerPlant' | 'factory'): { x: number; y: number } {
    const hq = hqOf(state, 0);
    for (let r = 80; r < 400; r += 40) {
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
            const x = hq.x + Math.cos(a) * r;
            const y = hq.y + Math.sin(a) * r;
            if (validatePlacement(state, type, x, y).ok) return { x, y };
        }
    }
    throw new Error('No valid build spot found near HQ');
}

describe('reduceWarfront', () => {
    it('applies a move command to owned units only', () => {
        const state = makePlayingState();
        const mine = firstUnitOf(state, 0);
        const theirs = firstUnitOf(state, 1);

        reduceWarfront(state, {
            type: 'command',
            slotIndex: 0,
            unitIds: [mine, theirs],
            order: { kind: 'move', x: 500, y: 500 },
            queue: false
        });

        expect(state.units[mine]!.orders[0]?.kind).toBe('move');
        expect(state.units[theirs]!.orders).toHaveLength(0);
        expect(state.actionSeq).toBe(1);
    });

    it('ignores commands before the game starts', () => {
        const state = makeTestState(2); // still in countdown
        const mine = firstUnitOf(state, 0);
        reduceWarfront(state, {
            type: 'command',
            slotIndex: 0,
            unitIds: [mine],
            order: { kind: 'move', x: 500, y: 500 },
            queue: false
        });
        expect(state.units[mine]!.orders).toHaveLength(0);
    });

    it('places a blueprint and sends the builder to it', () => {
        const state = makePlayingState();
        const builder = firstUnitOf(state, 0);
        const spot = findBuildSpot(state, 'powerPlant');
        const structuresBefore = Object.keys(state.structures).length;

        reduceWarfront(state, {
            type: 'placeStructure',
            slotIndex: 0,
            structureType: 'powerPlant',
            x: spot.x,
            y: spot.y,
            builderIds: [builder],
            queue: false
        });

        const structures = Object.values(state.structures);
        expect(structures.length).toBe(structuresBefore + 1);
        const blueprint = structures.find(s => s.type === 'powerPlant')!;
        expect(blueprint.buildProgress).toBe(0);
        expect(blueprint.owner).toBe(0);
        const order = state.units[builder]!.orders[0]!;
        expect(order.kind).toBe('build');
        expect(order.targetId).toBe(blueprint.id);
        const eng = state.units[builder]!;
        const d = Math.hypot(eng.x - blueprint.x, eng.y - blueprint.y);
        // Distant builders get a path immediately; on-site builders stay path-null.
        if (d > 80) {
            expect(eng.path).not.toBeNull();
        }
    });

    it('lets the HQ queue engineers but not tanks', () => {
        const state = makePlayingState();
        const hq = hqOf(state, 0);

        reduceWarfront(state, { type: 'queueUnit', slotIndex: 0, structureId: hq.id, unitType: 'engineer' });
        expect(hq.buildQueue).toEqual(['engineer']);

        reduceWarfront(state, { type: 'queueUnit', slotIndex: 0, structureId: hq.id, unitType: 'tank' });
        expect(hq.buildQueue).toEqual(['engineer']);
    });

    it('toggles multiple unit types onto factory auto-build', () => {
        const state = makePlayingState();
        const spot = findBuildSpot(state, 'factory');
        reduceWarfront(state, {
            type: 'placeStructure',
            slotIndex: 0,
            structureType: 'factory',
            x: spot.x,
            y: spot.y,
            builderIds: [],
            queue: false
        });
        const factory = Object.values(state.structures).find(s => s.type === 'factory')!;
        factory.buildProgress = 1;

        reduceWarfront(state, { type: 'setAutoBuild', slotIndex: 0, structureId: factory.id, unitType: 'scout' });
        expect(factory.autoBuild).toEqual(['scout']);

        reduceWarfront(state, { type: 'setAutoBuild', slotIndex: 0, structureId: factory.id, unitType: 'tank' });
        expect(factory.autoBuild).toEqual(['scout', 'tank']);

        reduceWarfront(state, { type: 'setAutoBuild', slotIndex: 0, structureId: factory.id, unitType: 'scout' });
        expect(factory.autoBuild).toEqual(['tank']);

        reduceWarfront(state, { type: 'setAutoBuild', slotIndex: 0, structureId: factory.id, unitType: 'tank' });
        expect(factory.autoBuild).toEqual([]);
    });

    it('rejects research-locked unit types until unlocked', () => {
        const state = makePlayingState();
        const spot = findBuildSpot(state, 'factory');
        reduceWarfront(state, {
            type: 'placeStructure',
            slotIndex: 0,
            structureType: 'factory',
            x: spot.x,
            y: spot.y,
            builderIds: [],
            queue: false
        });
        const factory = Object.values(state.structures).find(s => s.type === 'factory')!;
        factory.buildProgress = 1;

        reduceWarfront(state, { type: 'queueUnit', slotIndex: 0, structureId: factory.id, unitType: 'heavyTank' });
        expect(factory.buildQueue).toHaveLength(0);

        state.research[0]!.unlocked.push('heavyVehicles');
        reduceWarfront(state, { type: 'queueUnit', slotIndex: 0, structureId: factory.id, unitType: 'heavyTank' });
        expect(factory.buildQueue).toEqual(['heavyTank']);
    });

    it('counts down and transitions to playing on tickFrame', () => {
        const state = makeTestState(2);
        expect(state.phase).toBe('countdown');
        const totalTicks = WARFRONT_CONSTANTS.COUNTDOWN_SECONDS * WARFRONT_CONSTANTS.TICK_RATE_HZ;

        for (let i = 0; i <= totalTicks; i++) {
            reduceWarfront(state, { type: 'tickFrame' });
        }

        expect(state.phase).toBe('playing');
        expect(state.tick).toBeGreaterThan(0);
    });

    it('resign destroys the HQ, eliminates the player, and awards the win', () => {
        const state = makePlayingState(2);

        reduceWarfront(state, { type: 'resign', slotIndex: 0 });

        expect(state.players[0]!.eliminated).toBe(true);
        expect(Object.values(state.structures).some(s => s.owner === 0 && s.type === 'hq')).toBe(false);
        expect(state.phase).toBe('finished');
        expect(state.winnerId).toBe(1);
        expect(state.players[0]!.finishPlace).toBe(2);
        expect(state.players[1]!.finishPlace).toBe(1);
    });

    it('resign without an HQ uses the same FFA finish place', () => {
        const state = makePlayingState(2);
        for (const id of Object.keys(state.structures)) {
            if (state.structures[id]!.owner === 0) delete state.structures[id];
        }

        reduceWarfront(state, { type: 'resign', slotIndex: 0 });

        expect(state.players[0]!.eliminated).toBe(true);
        expect(state.players[0]!.finishPlace).toBe(2);
        expect(state.players[1]!.finishPlace).toBe(1);
        expect(state.phase).toBe('finished');
        expect(state.winnerId).toBe(1);
    });

    it('is deterministic: same actions produce identical states', () => {
        const run = () => {
            const state = makeTestState(2);
            for (let i = 0; i < 80; i++) {
                reduceWarfront(state, { type: 'tickFrame' });
            }
            const unit = firstUnitOf(state, 0);
            reduceWarfront(state, {
                type: 'command',
                slotIndex: 0,
                unitIds: [unit],
                order: { kind: 'move', x: 700, y: 700 },
                queue: false
            });
            for (let i = 0; i < 80; i++) {
                reduceWarfront(state, { type: 'tickFrame' });
            }
            return state;
        };

        expect(JSON.stringify(run())).toBe(JSON.stringify(run()));
    });

    it('setHoldFire toggles owned completed stationary artillery only', () => {
        const state = makePlayingState();
        const hq = hqOf(state, 0);

        function makeArty(partial: Partial<StructureState> & Pick<StructureState, 'id' | 'type' | 'owner'>): StructureState {
            const s: StructureState = {
                x: hq.x + 120,
                y: hq.y,
                hp: STRUCTURE_TYPES[partial.type].maxHp,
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
                shieldQuietTicks: 0,
                ...partial
            };
            state.structures[s.id] = s;
            return s;
        }

        const arty = makeArty({ id: 's_arty', owner: 0, type: 'artillery', targetId: 'enemy' });
        const tower = makeArty({ id: 's_tower', owner: 0, type: 'tower', targetId: 'enemy2' });
        const enemyArty = makeArty({ id: 's_enemy_arty', owner: 1, type: 'artillery' });
        const blueprint = makeArty({ id: 's_bp', owner: 0, type: 'artillery', buildProgress: 0.4 });

        reduceWarfront(state, {
            type: 'setHoldFire',
            slotIndex: 0,
            structureIds: [arty.id, tower.id, enemyArty.id, blueprint.id],
            holdFire: true
        });

        expect(arty.holdFire).toBe(true);
        expect(arty.targetId).toBeNull();
        expect(tower.holdFire).toBe(false);
        expect(tower.targetId).toBe('enemy2');
        expect(enemyArty.holdFire).toBe(false);
        expect(blueprint.holdFire).toBe(false);

        reduceWarfront(state, {
            type: 'setHoldFire',
            slotIndex: 0,
            structureIds: [arty.id],
            holdFire: false
        });
        expect(arty.holdFire).toBe(false);
    });

    it('stop clears orders, path, and sets holdFire', () => {
        const state = makePlayingState();
        const unitId = firstUnitOf(state, 0);
        const unit = state.units[unitId]!;
        unit.orders = [{ kind: 'move', x: 500, y: 500 }];
        unit.path = [{ x: 500, y: 500 }];
        unit.targetId = 'enemy';
        unit.holdFire = false;

        reduceWarfront(state, { type: 'stop', slotIndex: 0, unitIds: [unitId] });

        expect(unit.orders).toHaveLength(0);
        expect(unit.path).toBeNull();
        expect(unit.targetId).toBeNull();
        expect(unit.holdFire).toBe(true);
    });

    it('cancelStructure destroys incomplete owned blueprints', () => {
        const state = makePlayingState();
        const builder = firstUnitOf(state, 0);
        const spot = findBuildSpot(state, 'powerPlant');
        reduceWarfront(state, {
            type: 'placeStructure',
            slotIndex: 0,
            structureType: 'powerPlant',
            x: spot.x,
            y: spot.y,
            builderIds: [builder],
            queue: false
        });
        const blueprint = Object.values(state.structures).find(
            s => s.owner === 0 && s.type === 'powerPlant' && s.buildProgress < 1
        )!;
        expect(blueprint).toBeDefined();
        blueprint.buildProgress = 0.5;
        const massBefore = state.economies[0]!.mass;

        reduceWarfront(state, {
            type: 'cancelStructure',
            slotIndex: 0,
            structureId: blueprint.id
        });

        expect(state.structures[blueprint.id]).toBeUndefined();
        const expected =
            STRUCTURE_TYPES.powerPlant.massCost * 0.5 * WARFRONT_CONSTANTS.DEMOLISH_REFUND_RATE;
        expect(state.economies[0]!.mass).toBeCloseTo(massBefore + expected);
    });

    it('clearQueue empties factory queue and refunds in-progress production', () => {
        const state = makePlayingState();
        const hq = hqOf(state, 0);
        hq.buildQueue = ['engineer', 'engineer'];
        hq.production = { unitType: 'engineer', progress: 0.4 };
        const massBefore = state.economies[0]!.mass;

        reduceWarfront(state, { type: 'clearQueue', slotIndex: 0, structureId: hq.id });

        expect(hq.buildQueue).toHaveLength(0);
        expect(hq.production).toBeNull();
        expect(state.economies[0]!.mass).toBeCloseTo(
            massBefore + UNIT_TYPES.engineer.massCost * 0.4 * WARFRONT_CONSTANTS.DEMOLISH_REFUND_RATE
        );
    });

    it('setRally stores coordinates on factories', () => {
        const state = makePlayingState();
        const hq = hqOf(state, 0);

        reduceWarfront(state, {
            type: 'setRally',
            slotIndex: 0,
            structureId: hq.id,
            x: 640,
            y: 480
        });

        expect(hq.rallyX).toBe(640);
        expect(hq.rallyY).toBe(480);
    });

    it('setResearchProject activates when a research plant exists', () => {
        const state = makePlayingState();
        const hq = hqOf(state, 0);
        const plant: StructureState = {
            id: 's_plant',
            owner: 0,
            type: 'researchPlant',
            x: hq.x + 150,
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
        state.structures[plant.id] = plant;

        reduceWarfront(state, {
            type: 'setResearchProject',
            slotIndex: 0,
            projectId: 'landHealth1',
            active: true
        });

        expect(state.research[0]!.active).toContain('landHealth1');
    });

    it('setGameSpeed updates and clamps for exactly one human', () => {
        const state = makePlayingState(2);
        state.players[1]!.isAI = true;
        const speedCfg = WARFRONT_CONSTANTS.CONFIG.GAME_SPEED;

        reduceWarfront(state, { type: 'setGameSpeed', gameSpeed: 1.5 });
        expect(state.gameplaySettings.gameSpeed).toBe(1.5);

        reduceWarfront(state, { type: 'setGameSpeed', gameSpeed: 99 });
        expect(state.gameplaySettings.gameSpeed).toBe(speedCfg.max);

        reduceWarfront(state, { type: 'setGameSpeed', gameSpeed: 0.01 });
        expect(state.gameplaySettings.gameSpeed).toBe(speedCfg.min);
    });

    it('setGameSpeed is ignored when more than one human is present', () => {
        const state = makePlayingState(2);
        const before = state.gameplaySettings.gameSpeed;

        reduceWarfront(state, { type: 'setGameSpeed', gameSpeed: 2 });

        expect(state.gameplaySettings.gameSpeed).toBe(before);
    });

    it('demolish refunds owned units and structures but not HQ or enemies', () => {
        const state = makePlayingState();
        const mine = firstUnitOf(state, 0);
        const theirs = firstUnitOf(state, 1);
        const hq = hqOf(state, 0);
        const plant: StructureState = {
            id: 's_plant_demo',
            owner: 0,
            type: 'powerPlant',
            x: hq.x + 200,
            y: hq.y,
            hp: STRUCTURE_TYPES.powerPlant.maxHp,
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
        state.structures[plant.id] = plant;

        const massBefore = state.economies[0]!.mass;
        const energyBefore = state.economies[0]!.energy;
        const unitType = state.units[mine]!.type;

        reduceWarfront(state, {
            type: 'demolish',
            slotIndex: 0,
            unitIds: [mine, theirs],
            structureIds: [plant.id, hq.id]
        });

        expect(state.units[mine]).toBeUndefined();
        expect(state.units[theirs]).toBeDefined();
        expect(state.structures[plant.id]).toBeUndefined();
        expect(state.structures[hq.id]).toBeDefined();

        const rate = WARFRONT_CONSTANTS.DEMOLISH_REFUND_RATE;
        const expectedMass =
            UNIT_TYPES[unitType].massCost * rate + STRUCTURE_TYPES.powerPlant.massCost * rate;
        const expectedEnergy =
            UNIT_TYPES[unitType].energyCost * rate + STRUCTURE_TYPES.powerPlant.energyCost * rate;
        expect(state.economies[0]!.mass).toBeCloseTo(massBefore + expectedMass);
        expect(state.economies[0]!.energy).toBeCloseTo(energyBefore + expectedEnergy);
    });
});
