import { describe, expect, it } from 'vitest';
import type { GameRecord } from '../types';
import { ensureCampaignLevelsState, switchActiveLevel } from '../level/levelState';
import {
    exitButtonLabel,
    formatExitsForPrompt,
    listRoomExitsForRoom,
    matchLevelTransitionFromPlayerText,
    type RoomExitView
} from './explorationMapFormat';
import { ensureLevelGenerated, projectActiveBlueprintMap } from '../level/levelState';

const sunlessScenario = {
    id: 'sunless-citadel',
    useBlueprintLevels: true,
    startingLevelId: 'ravine_approach'
} as import('../types').Scenario;

function townShrineGame(): GameRecord {
    const game: GameRecord = {
        gameId: 'transition-format-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [{ slotIndex: 0, name: 'Bar', color: '#f00' }],
        createdAt: Date.now(),
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: {
                '0': {
                    id: 'sheet-0',
                    ownerSlot: 0,
                    name: 'Bar',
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
            chatTail: [],
            party: { groups: [{ threadId: 'main', memberSlots: [0] }] }
        }
    };
    ensureCampaignLevelsState(game, sunlessScenario, [0]);
    switchActiveLevel(game, sunlessScenario, 'town_oakhurst', [0], 'shrine');
    return game;
}

function ravineStairsGame(): GameRecord {
    const game: GameRecord = {
        gameId: 'exit-direction-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [{ slotIndex: 0, name: 'Bar', color: '#f00' }],
        createdAt: Date.now(),
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: {
                '0': {
                    id: 'sheet-0',
                    ownerSlot: 0,
                    name: 'Bar',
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
    ensureCampaignLevelsState(game, sunlessScenario, [0]);
    return game;
}

describe('listRoomExitsForRoom', () => {
    it('lists every distinct exit at armory including the gated stairs', () => {
        const game = ravineStairsGame();
        ensureLevelGenerated(game, sunlessScenario, 'citadel_l1', [0], undefined, 'a');
        game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
        projectActiveBlueprintMap(game, [0], { '0': 'armory' });
        const exits = listRoomExitsForRoom(game, 'armory');
        const dirs = exits.map((e) => e.direction).filter(Boolean);
        expect(new Set(dirs).size).toBeLessThan(dirs.length);
        expect(exits.find((e) => e.roomId === 'entry-chamber')?.blocked).toBe(false);
        expect(exits.find((e) => e.roomId === 'descent-stairs')?.blocked).toBe(true);
        expect(exits.find((e) => e.roomId === 'goblin-hall')?.blocked).toBe(true);
    });

    it('shows descent-stairs as passable after the armory gate opens', () => {
        const game = ravineStairsGame();
        ensureLevelGenerated(game, sunlessScenario, 'citadel_l1', [0], undefined, 'a');
        game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
        projectActiveBlueprintMap(game, [0], { '0': 'armory' });
        const level = game.dnd.campaignLevels!.levelsById.citadel_l1!;
        const conn = level.blueprint.connections.find(
            (c) =>
                (c.from === 'armory' && c.to === 'descent-stairs') ||
                (c.from === 'descent-stairs' && c.to === 'armory')
        );
        conn!.doorOpen = true;
        projectActiveBlueprintMap(game, [0], { '0': 'armory' });
        const stairs = listRoomExitsForRoom(game, 'armory').find((e) => e.roomId === 'descent-stairs');
        expect(stairs?.blocked).toBe(false);
    });

    it('picks the nearest northern exit at descent-stairs', () => {
        const game = ravineStairsGame();
        ensureLevelGenerated(game, sunlessScenario, 'citadel_l1', [0], undefined, 'a');
        game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
        projectActiveBlueprintMap(game, [0], { '0': 'descent-stairs' });
        const exits = listRoomExitsForRoom(game, 'descent-stairs');
        const north = exits.filter((e) => e.direction === 'n');
        expect(north.length).toBeGreaterThanOrEqual(1);
        expect(north.some((e) => e.roomId === 'entry-chamber')).toBe(true);
    });

    it('lists north and south exits at entry-chamber on the tile map', () => {
        const game = ravineStairsGame();
        ensureLevelGenerated(game, sunlessScenario, 'citadel_l1', [0], undefined, 'a');
        game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
        projectActiveBlueprintMap(game, [0], { '0': 'entry-chamber' });
        const byDir = new Map(
            listRoomExitsForRoom(game, 'entry-chamber').map((e) => [e.direction, e])
        );
        expect(byDir.get('n')?.roomId).toBe('armory');
        expect(byDir.get('s')?.roomId).toBe('descent-stairs');
        expect(byDir.get('w')?.roomId).toBe('trapped-corridor');
        expect(byDir.get('e')?.roomId).toBe('kobold-lair');
    });

    it('lists at most one exit per compass direction at ravine-stairs', () => {
        const game = ravineStairsGame();
        const exits = listRoomExitsForRoom(game, 'ravine-stairs');
        const dirs = exits.map((e) => e.direction).filter(Boolean);
        expect(new Set(dirs).size).toBe(dirs.length);
        expect(exits.length).toBeGreaterThanOrEqual(3);
    });
});

describe('formatExitsForPrompt', () => {
    it('includes doorStates hints on blocked exits for beat plan and bookkeeping', () => {
        const game = ravineStairsGame();
        ensureLevelGenerated(game, sunlessScenario, 'citadel_l1', [0], undefined, 'a');
        game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
        projectActiveBlueprintMap(game, [0], { '0': 'armory' });
        const block = formatExitsForPrompt(game, 0);
        expect(block).toContain(
            'doorStates [{ "from": "armory", "to": "goblin-hall", "open": true }]'
        );
    });
});

describe('exitButtonLabel', () => {
    it('uses compass labels, not destination names', () => {
        const exits: RoomExitView[] = [
            { direction: 'w', roomId: 'old-road', label: 'Old Cart Track', blocked: false }
        ];
        expect(exitButtonLabel(exits[0]!, exits)).toBe('West');
    });

    it('disambiguates when multiple exits share a direction', () => {
        const exits: RoomExitView[] = [
            { direction: 's', roomId: 'entry-chamber', label: 'Entry Chamber', blocked: false },
            { direction: 's', roomId: 'descent-stairs', label: 'Stairs Down', blocked: false }
        ];
        expect(exitButtonLabel(exits[0]!, exits)).toBe('South (Entry Chamber)');
        expect(exitButtonLabel(exits[1]!, exits)).toBe('South (Stairs Down)');
    });
});

describe('matchLevelTransitionFromPlayerText', () => {
    it('matches exit transition button text from shrine to ravine', () => {
        const game = townShrineGame();
        const match = matchLevelTransitionFromPlayerText(
            game,
            'shrine',
            'take road to the ravine'
        );
        expect(match?.toLevelId).toBe('ravine_approach');
        expect(match?.toRoomId).toBe('old-road');
    });
});
