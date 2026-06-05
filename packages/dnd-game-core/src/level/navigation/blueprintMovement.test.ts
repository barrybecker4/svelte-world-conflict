import { describe, expect, it } from 'vitest';
import type { GameRecord } from '../../types';
import {
    listBlueprintExits,
    listBlueprintNavigationExits,
    movementBlockReason,
    resolveConnectedRoomInDirection,
    roomInDirectionByLayout
} from '../blueprintMovement';
import { generateProceduralBlueprint } from '../generation/proceduralBlueprint';
import { projectLevelToExplorationMap } from '../blueprintToMap';
import { ensureCampaignLevelsState, ensureLevelGenerated, projectActiveBlueprintMap } from '../levelState';
import { requireLevelConstraints } from '../constraints/levelConstraints';

function ravineGame(): GameRecord {
    const game: GameRecord = {
        gameId: 'movement-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [{ slotIndex: 0, name: 'Bari', color: '#f00' }],
        createdAt: Date.now(),
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: {
                '0': {
                    id: 'sheet-0',
                    ownerSlot: 0,
                    name: 'Bari',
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
    ensureCampaignLevelsState(
        game,
        { id: 'sunless-citadel', useBlueprintLevels: true, startingLevelId: 'ravine_approach' } as import('../../types').Scenario,
        [0]
    );
    return game;
}

describe('blueprintMovement', () => {
    it('allows east from ravine-stairs into twisted-grove', () => {
        const game = ravineGame();
        const levelState = game.dnd.campaignLevels!.levelsById.ravine_approach!;
        const constraints = requireLevelConstraints('sunless-citadel');
        const result = resolveConnectedRoomInDirection(
            game,
            levelState,
            constraints,
            'ravine_approach',
            'ravine-stairs',
            'e'
        );
        expect(result.roomId).toBe('twisted-grove');
        expect(result.blocked).toBeUndefined();
    });

    it('steps west from twisted-grove to ravine-stairs not old-road', () => {
        const game = ravineGame();
        const levelState = game.dnd.campaignLevels!.levelsById.ravine_approach!;
        const constraints = requireLevelConstraints('sunless-citadel');
        const result = resolveConnectedRoomInDirection(
            game,
            levelState,
            constraints,
            'ravine_approach',
            'twisted-grove',
            'w'
        );
        expect(result.roomId).toBe('ravine-stairs');
        expect(result.blocked).toBeUndefined();
    });

    it('does not invent an east exit from twisted-grove when only west passages exist', () => {
        const game = ravineGame();
        const levelState = game.dnd.campaignLevels!.levelsById.ravine_approach!;
        const grove = levelState.blueprint.rooms.find((r) => r.id === 'twisted-grove')!;
        const road = levelState.blueprint.rooms.find((r) => r.id === 'old-road')!;
        grove.x = -1;
        road.x = 1;

        const constraints = requireLevelConstraints('sunless-citadel');
        const east = resolveConnectedRoomInDirection(
            game,
            levelState,
            constraints,
            'ravine_approach',
            'twisted-grove',
            'e'
        );
        expect(east.roomId).toBeUndefined();
        expect(east.blocked).toBe('level_edge');

        const exits = listBlueprintExits(
            game,
            levelState,
            constraints,
            'ravine_approach',
            'twisted-grove'
        );
        expect(exits.some((e) => e.direction === 'e')).toBe(false);

        const west = resolveConnectedRoomInDirection(
            game,
            levelState,
            constraints,
            'ravine_approach',
            'twisted-grove',
            'w'
        );
        expect(west.roomId).toBeDefined();
        expect(['ravine-stairs', 'old-road']).toContain(west.roomId);
    });

    it('east from ravine-stairs uses constraint exit when layout x is mirrored', () => {
        const game = ravineGame();
        const levelState = game.dnd.campaignLevels!.levelsById.ravine_approach!;
        const grove = levelState.blueprint.rooms.find((r) => r.id === 'twisted-grove')!;
        const road = levelState.blueprint.rooms.find((r) => r.id === 'old-road')!;
        grove.x = -1;
        road.x = 1;

        const constraints = requireLevelConstraints('sunless-citadel');
        const east = resolveConnectedRoomInDirection(
            game,
            levelState,
            constraints,
            'ravine_approach',
            'ravine-stairs',
            'e'
        );
        expect(east.roomId).toBe('twisted-grove');

        const exits = listBlueprintExits(
            game,
            levelState,
            constraints,
            'ravine_approach',
            'ravine-stairs'
        );
        const eastExit = exits.find((e) => e.direction === 'e');
        expect(eastExit?.roomId).toBe('twisted-grove');
    });

    it('allows west from ravine-stairs toward old-road', () => {
        const game = ravineGame();
        const levelState = game.dnd.campaignLevels!.levelsById.ravine_approach!;
        const constraints = requireLevelConstraints('sunless-citadel');
        const result = resolveConnectedRoomInDirection(
            game,
            levelState,
            constraints,
            'ravine_approach',
            'ravine-stairs',
            'w'
        );
        expect(result.roomId).toBe('old-road');
        expect(result.blocked).toBeUndefined();
    });

    it('allows north from ravine-stairs into collapsed-courtyard', () => {
        const game = ravineGame();
        const levelState = game.dnd.campaignLevels!.levelsById.ravine_approach!;
        const constraints = requireLevelConstraints('sunless-citadel');
        const result = resolveConnectedRoomInDirection(
            game,
            levelState,
            constraints,
            'ravine_approach',
            'ravine-stairs',
            'n'
        );
        expect(result.roomId).toBe('collapsed-courtyard');
        expect(result.blocked).toBeUndefined();
    });

    it('blocks level_edge when no connected room lies that way', () => {
        const game = ravineGame();
        const levelState = game.dnd.campaignLevels!.levelsById.ravine_approach!;
        const constraints = requireLevelConstraints('sunless-citadel');
        const result = resolveConnectedRoomInDirection(
            game,
            levelState,
            constraints,
            'ravine_approach',
            'ravine-stairs',
            's'
        );
        expect(result.roomId).toBeUndefined();
        expect(result.blocked).toBe('level_edge');
    });

    it('blocks closed doors on dungeon connections', () => {
        const game = ravineGame();
        const scenario = {
            id: 'sunless-citadel',
            useBlueprintLevels: true,
            startingLevelId: 'ravine_approach'
        } as import('../../types').Scenario;
        const levels = game.dnd.campaignLevels!;
        levels.activeLevelId = 'citadel_l1';
        ensureLevelGenerated(game, scenario, 'citadel_l1', [0]);
        projectActiveBlueprintMap(game, [0], { '0': 'entry-chamber' });
        const levelState = levels.levelsById.citadel_l1!;
        const constraints = requireLevelConstraints('sunless-citadel');
        const map = game.dnd.explorationMap!;
        for (const conn of map.connections) {
            if (conn.from === 'entry-chamber' && conn.to === 'kobold-lair') {
                conn.doorOpen = false;
            }
        }
        const block = movementBlockReason(
            game,
            levelState,
            constraints,
            'citadel_l1',
            'entry-chamber',
            'kobold-lair'
        );
        expect(block).toBe('closed_door');
        const blocked = resolveConnectedRoomInDirection(
            game,
            levelState,
            constraints,
            'citadel_l1',
            'entry-chamber',
            'e'
        );
        expect(blocked.roomId).toBe('kobold-lair');
        expect(blocked.blocked).toBe('closed_door');

        const traversing = resolveConnectedRoomInDirection(
            game,
            levelState,
            constraints,
            'citadel_l1',
            'entry-chamber',
            'e',
            { allowTraversal: true }
        );
        expect(traversing.roomId).toBe('kobold-lair');
        expect(traversing.blocked).toBeUndefined();
    });

    it('places citadel entry neighbors on the expected layout axes', () => {
        const constraints = requireLevelConstraints('sunless-citadel');
        const blueprint = generateProceduralBlueprint(constraints, 'citadel_l1', 'layout-axis-test');
        const neighbors = blueprint.connections
            .filter((c) => c.from === 'entry-chamber' || c.to === 'entry-chamber')
            .map((c) => (c.from === 'entry-chamber' ? c.to : c.from));
        expect(roomInDirectionByLayout(blueprint.rooms, 'entry-chamber', 'n', neighbors)).toBe('armory');
        expect(roomInDirectionByLayout(blueprint.rooms, 'entry-chamber', 's', neighbors)).toBe(
            'descent-stairs'
        );
        expect(roomInDirectionByLayout(blueprint.rooms, 'entry-chamber', 'w', neighbors)).toBe(
            'trapped-corridor'
        );
        expect(roomInDirectionByLayout(blueprint.rooms, 'entry-chamber', 'e', neighbors)).toBe(
            'kobold-lair'
        );
    });

    it('treats stairs connections as passable exits', () => {
        const constraints = requireLevelConstraints('forge-of-fury');
        const blueprint = generateProceduralBlueprint(constraints, 'forge_l2', 'stairs-exit-test');
        const levelState = {
            blueprint,
            revealState: {
                revealedRoomIds: ['forge-stairs', 'duergar-workshop'],
                revealedBySlot: { '0': ['forge-stairs', 'duergar-workshop'] },
                entityStates: {}
            }
        };
        const game: GameRecord = {
            gameId: 'stairs-exit',
            status: 'ACTIVE',
            hostSlotIndex: 0,
            maxPlayers: 4,
            players: [],
            createdAt: 0,
            dnd: {
                scenarioId: 'forge-of-fury',
                sheets: {},
                log: { compressedSummary: '', recentEvents: [] },
                chatTail: [],
                campaignLevels: {
                    activeLevelId: 'forge_l2',
                    mode: 'blueprint',
                    levelsById: { forge_l2: levelState }
                },
                explorationMap: projectLevelToExplorationMap(levelState, constraints, [0], {
                    '0': 'forge-stairs'
                })
            }
        };
        const exits = listBlueprintExits(game, levelState, constraints, 'forge_l2', 'forge-stairs');
        const north = exits.find((e) => e.direction === 'n');
        expect(north?.roomId).toBe('duergar-workshop');
        expect(north?.blocked).toBe(false);
    });

    it('lists exits with blocked flags', () => {
        const game = ravineGame();
        const levelState = game.dnd.campaignLevels!.levelsById.ravine_approach!;
        const constraints = requireLevelConstraints('sunless-citadel');
        const exits = listBlueprintExits(
            game,
            levelState,
            constraints,
            'ravine_approach',
            'ravine-stairs'
        );
        expect(exits.some((e) => e.roomId === 'collapsed-courtyard' && !e.blocked)).toBe(true);
    });

    it('lists every graph neighbor at old-road', () => {
        const game = ravineGame();
        const levelState = game.dnd.campaignLevels!.levelsById.ravine_approach!;
        const constraints = requireLevelConstraints('sunless-citadel');
        const exits = listBlueprintExits(
            game,
            levelState,
            constraints,
            'ravine_approach',
            'old-road'
        );
        const roomIds = exits.map((e) => e.roomId);
        expect(roomIds).toContain('twisted-grove');
        expect(roomIds).toContain('ravine-stairs');
    });

    it('lists every west exit at twisted-grove', () => {
        const game = ravineGame();
        const levelState = game.dnd.campaignLevels!.levelsById.ravine_approach!;
        const constraints = requireLevelConstraints('sunless-citadel');
        const exits = listBlueprintNavigationExits(
            game,
            levelState,
            constraints,
            'ravine_approach',
            'twisted-grove'
        );
        const west = exits.filter((e) => e.direction === 'w');
        expect(west).toHaveLength(2);
        expect(west.map((e) => e.roomId).sort()).toEqual(['old-road', 'ravine-stairs']);
    });
});
