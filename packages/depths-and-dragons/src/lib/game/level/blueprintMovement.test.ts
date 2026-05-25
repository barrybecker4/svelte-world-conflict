import { describe, expect, it } from 'vitest';
import type { GameRecord } from '../types';
import {
    listBlueprintExits,
    movementBlockReason,
    resolveConnectedRoomInDirection,
    roomInDirectionByLayout
} from './blueprintMovement';
import { generateProceduralBlueprint } from './proceduralBlueprint';
import { ensureCampaignLevelsState, ensureLevelGenerated, projectActiveBlueprintMap } from './levelState';
import { requireLevelConstraints } from './levelConstraints';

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
        { id: 'sunless-citadel', useBlueprintLevels: true, startingLevelId: 'ravine_approach' } as import('../types').Scenario,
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

    it('allows west from ravine-stairs toward old-road via the grove', () => {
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
        } as import('../types').Scenario;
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

    it('does not treat east-west neighbors as north/south on citadel entry', () => {
        const constraints = requireLevelConstraints('sunless-citadel');
        const blueprint = generateProceduralBlueprint(constraints, 'citadel_l1', 'layout-axis-test');
        const neighbors = blueprint.connections
            .filter((c) => c.from === 'entry-chamber' || c.to === 'entry-chamber')
            .map((c) => (c.from === 'entry-chamber' ? c.to : c.from));
        expect(roomInDirectionByLayout(blueprint.rooms, 'entry-chamber', 'n', neighbors)).toBeUndefined();
        expect(roomInDirectionByLayout(blueprint.rooms, 'entry-chamber', 's', neighbors)).toBeUndefined();
        expect(roomInDirectionByLayout(blueprint.rooms, 'entry-chamber', 'w', neighbors)).toBe(
            'trapped-corridor'
        );
        expect(roomInDirectionByLayout(blueprint.rooms, 'entry-chamber', 'e', neighbors)).toBe(
            'kobold-lair'
        );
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
});
