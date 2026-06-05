import { describe, expect, it } from 'vitest';
import {
    getLevelConstraints,
    listLevelConstraintsPacks,
    requireLevelConstraints,
    resolveStartingLevelId,
    validateAllScenarioConstraints
} from '../constraints/levelConstraints';
import { validateStaticMapBank } from './mapBank';
import { generateProceduralBlueprint, scaleContentBudget } from './proceduralBlueprint';
import { validateBlueprintAgainstConstraints } from '../validation/blueprintValidator';
import { createExplorationMapFromBlueprint, createInitialRevealState } from '../blueprintToMap';
import {
    ensureCampaignLevelsState,
    isBlueprintMode,
    revealRoomInActiveLevel
} from '../levelState';
import type { GameRecord, Player } from '../../types';

describe('levelConstraints', () => {
    it('loads packs for all scenarios', () => {
        const result = validateAllScenarioConstraints([
            'sunless-citadel',
            'crypt-of-the-ember-king',
            'forge-of-fury'
        ]);
        expect(result.ok).toBe(true);
        expect(listLevelConstraintsPacks().length).toBe(3);
    });

    it('resolves starting level from starting location', () => {
        expect(resolveStartingLevelId('sunless-citadel', 'ravine-stairs')).toBe('ravine_approach');
        expect(resolveStartingLevelId('crypt-of-the-ember-king', 'barrow-approach')).toBe(
            'barrow_approach'
        );
    });
});

describe('static map bank', () => {
    it('validates all sunless-citadel variant-a levels', () => {
        const constraints = requireLevelConstraints('sunless-citadel');
        const result = validateStaticMapBank('sunless-citadel');
        expect(result.ok, !result.ok ? result.errors.join('\n') : '').toBe(true);
    });
});

describe('proceduralBlueprint', () => {
    it('generates valid blueprint for each level', () => {
        const constraints = requireLevelConstraints('sunless-citadel');
        for (const level of constraints.levels) {
            const blueprint = generateProceduralBlueprint(constraints, level.id, 'game-a', 1000);
            const validation = validateBlueprintAgainstConstraints(blueprint, constraints);
            expect(validation.ok, validation.issues.map((i) => i.message).join('; ')).toBe(true);
            expect(blueprint.rooms.length).toBeGreaterThan(0);
        }
    });

    it('produces different entity placement for different game ids', () => {
        const constraints = requireLevelConstraints('sunless-citadel');
        const a = generateProceduralBlueprint(constraints, 'citadel_l1', 'game-a', 1000);
        const b = generateProceduralBlueprint(constraints, 'citadel_l1', 'game-b', 1000);
        expect(a.seed).not.toBe(b.seed);
        expect(JSON.stringify(a.entities)).not.toBe(JSON.stringify(b.entities));
    });

    it('hard difficulty increases monster budget and favors tougher types', () => {
        const constraints = requireLevelConstraints('sunless-citadel');
        const easy = generateProceduralBlueprint(constraints, 'citadel_l1', 'diff-easy', 1000, {
            difficulty: 'easy'
        });
        const hard = generateProceduralBlueprint(constraints, 'citadel_l1', 'diff-hard', 1000, {
            difficulty: 'hard'
        });
        const easyMonsters = easy.entities.filter((e) => e.kind === 'monster');
        const hardMonsters = hard.entities.filter((e) => e.kind === 'monster');
        expect(hardMonsters.length).toBeGreaterThanOrEqual(easyMonsters.length);
        const hardOrcs = hardMonsters.filter((m) => m.entityId === 'orc').length;
        const easyOrcs = easyMonsters.filter((m) => m.entityId === 'orc').length;
        expect(hardOrcs).toBeGreaterThanOrEqual(easyOrcs);
        const scaled = scaleContentBudget(constraints.contentBudgets?.citadel_l1, 'hard');
        expect(scaled?.maxMonsters).toBeGreaterThan(constraints.contentBudgets!.citadel_l1!.maxMonsters!);
    });
});

describe('proceduralBlueprint layout', () => {
    it('places collapsed-courtyard north of ravine-stairs', () => {
        const constraints = requireLevelConstraints('sunless-citadel');
        const blueprint = generateProceduralBlueprint(constraints, 'ravine_approach', 'layout-north', 42);
        const stairs = blueprint.rooms.find((r) => r.id === 'ravine-stairs');
        const collapsed = blueprint.rooms.find((r) => r.id === 'collapsed-courtyard');
        expect(stairs).toBeDefined();
        expect(collapsed).toBeDefined();
        expect(collapsed!.y).toBeLessThan(stairs!.y);
    });

    it('places twisted-grove east of ravine-stairs', () => {
        const constraints = requireLevelConstraints('sunless-citadel');
        const blueprint = generateProceduralBlueprint(constraints, 'ravine_approach', 'layout-east', 42);
        const stairs = blueprint.rooms.find((r) => r.id === 'ravine-stairs');
        const grove = blueprint.rooms.find((r) => r.id === 'twisted-grove');
        expect(stairs).toBeDefined();
        expect(grove).toBeDefined();
        expect(grove!.x).toBeGreaterThan(stairs!.x);
    });

    it('keeps adjacent forge_l1 rooms close on the grid', () => {
        const constraints = requireLevelConstraints('forge-of-fury');
        const blueprint = generateProceduralBlueprint(constraints, 'forge_l1', 'compact-forge', 99);
        const arch = blueprint.rooms.find((r) => r.id === 'frost-arch');
        const camp = blueprint.rooms.find((r) => r.id === 'orc-war-camp');
        expect(arch).toBeDefined();
        expect(camp).toBeDefined();
        const graphDist = Math.abs(arch!.x - camp!.x) + Math.abs(arch!.y - camp!.y);
        expect(graphDist).toBeLessThanOrEqual(3);
    });
});

describe('blueprintToMap', () => {
    it('instantiates map with only starting room revealed', () => {
        const constraints = requireLevelConstraints('sunless-citadel');
        const blueprint = generateProceduralBlueprint(constraints, 'ravine_approach', 'game-a', 1000);
        const revealState = createInitialRevealState('ravine-stairs', [0, 1], blueprint.entities);
        const map = createExplorationMapFromBlueprint(
            blueprint,
            constraints,
            revealState,
            [0, 1]
        );
        expect(map.locations['ravine-stairs']).toBeDefined();
        expect(map.exploredBySlot['0']).toEqual(['ravine-stairs']);
        expect(Object.keys(map.locations).length).toBe(blueprint.rooms.length);
        expect(map.regions).toBeDefined();
    });
});

describe('levelState', () => {
    const players: Player[] = [
        { slotIndex: 0, name: 'A', color: '#f00' },
        { slotIndex: 1, name: 'B', color: '#0f0' }
    ];

    function makeGame(gameId: string): GameRecord {
        return {
            gameId,
            status: 'ACTIVE',
            hostSlotIndex: 0,
            maxPlayers: 4,
            players,
            createdAt: Date.now(),
            dnd: {
                scenarioId: 'sunless-citadel',
                sheets: {
                    '0': {
                        id: 'sheet-0',
                        ownerSlot: 0,
                        name: 'A',
                        class: 'Fighter',
                        race: 'Human',
                        gender: 'Male',
                        level: 1,
                        hp: { current: 10, max: 10 },
                        ac: 16,
                        abilities: { STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 10 },
                        savingThrows: [],
                        skills: [],
                        inventory: [],
                        spells: [],
                        spellSlots: { byLevel: {} },
                        languages: ['Common'],
                        features: [],
                        conditions: [],
                        xp: 0,
                        gold: 10,
                        notes: ''
                    }
                },
                log: { compressedSummary: '', recentEvents: [] },
                chatTail: []
            }
        };
    }

    it('locks blueprint per campaign', () => {
        const game = makeGame('campaign-1');
        const scenario = {
            id: 'sunless-citadel',
            useBlueprintLevels: true,
            startingLevelId: 'ravine_approach'
        } as import('../../types').Scenario;
        ensureCampaignLevelsState(game, scenario, [0]);
        const first = game.dnd.campaignLevels!.levelsById.ravine_approach!.blueprint;
        ensureCampaignLevelsState(game, scenario, [0]);
        const second = game.dnd.campaignLevels!.levelsById.ravine_approach!.blueprint;
        expect(first).toBe(second);
        expect(isBlueprintMode(game)).toBe(true);
        const variantId = game.dnd.campaignLevels!.levelsById.ravine_approach!.variantId;
        expect(['a', 'b', 'c', 'd']).toContain(variantId);
        expect(first.variantId).toBe(variantId);
        expect(first.seed).toBe(`sunless-citadel:ravine_approach:${variantId}`);
    });

    it('reveals rooms without changing topology', () => {
        const game = makeGame('campaign-2');
        const scenario = {
            id: 'sunless-citadel',
            useBlueprintLevels: true,
            startingLevelId: 'ravine_approach'
        } as import('../../types').Scenario;
        ensureCampaignLevelsState(game, scenario, [0]);
        const roomCount = Object.keys(game.dnd.explorationMap!.locations).length;
        revealRoomInActiveLevel(game, 'twisted-grove', ['0']);
        expect(Object.keys(game.dnd.explorationMap!.locations).length).toBe(roomCount);
        expect(game.dnd.explorationMap!.exploredBySlot['0']).toContain('twisted-grove');
    });
});

describe('town vs ravine separation', () => {
    it('town and ravine are separate levels', () => {
        const constraints = getLevelConstraints('sunless-citadel')!;
        const townRooms = constraints.requiredRooms.filter((r) => r.levelId === 'town_oakhurst');
        const ravineRooms = constraints.requiredRooms.filter((r) => r.levelId === 'ravine_approach');
        expect(townRooms.some((r) => r.roomId === 'market-square')).toBe(true);
        expect(townRooms.some((r) => r.roomId === 'oakhurst-church')).toBe(true);
        expect(townRooms.some((r) => r.roomId === 'home-mill-1')).toBe(true);
        expect(townRooms.some((r) => r.roomId === 'home-mill-5')).toBe(true);
        expect(townRooms.length).toBe(14);
        expect(ravineRooms.some((r) => r.roomId === 'ravine-stairs')).toBe(true);
        expect(
            constraints.levelTransitions.some(
                (t) => t.fromLevelId === 'town_oakhurst' && t.toLevelId === 'ravine_approach'
            )
        ).toBe(true);
    });
});
