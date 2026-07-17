import { describe, expect, it } from 'vitest';
import type { GameRecord, Scenario } from '../../types';
import { ensureCampaignLevelsState } from '../../level/levelState';
import {
    exitButtonLabel,
    formatExplorationMapForPrompt,
    formatMapCreatureTokensAtRoom,
    formatMapCreatureTokensForPrompt,
    formatExitsForPrompt,
    formatCompassNavForPrompt,
    formatSpatialLockForPrompt,
    listCompassNavSlotsForRoom,
    listRoomExitsForRoom,
    type RoomExitView
} from './explorationMapFormat';
import { ensureLevelGenerated, hydrateCampaignLevels, projectActiveBlueprintMap } from '../../level/levelState';

const sunlessScenario = {
    id: 'sunless-citadel',
    useBlueprintLevels: true,
    startingLevelId: 'ravine_approach'
} as Scenario;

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
        const dirs = exits.map(e => e.direction).filter(Boolean);
        expect(new Set(dirs).size).toBeLessThan(dirs.length);
        expect(exits.find(e => e.roomId === 'entry-chamber')?.blocked).toBe(false);
        expect(exits.find(e => e.roomId === 'descent-stairs')?.blocked).toBe(true);
        expect(exits.find(e => e.roomId === 'goblin-hall')?.blocked).toBe(true);
    });

    it('shows descent-stairs as passable after the armory gate opens', () => {
        const game = ravineStairsGame();
        ensureLevelGenerated(game, sunlessScenario, 'citadel_l1', [0], undefined, 'a');
        game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
        projectActiveBlueprintMap(game, [0], { '0': 'armory' });
        const level = game.dnd.campaignLevels!.levelsById.citadel_l1!;
        const conn = level.blueprint.connections.find(
            c =>
                (c.from === 'armory' && c.to === 'descent-stairs') || (c.from === 'descent-stairs' && c.to === 'armory')
        );
        conn!.doorOpen = true;
        projectActiveBlueprintMap(game, [0], { '0': 'armory' });
        const stairs = listRoomExitsForRoom(game, 'armory').find(e => e.roomId === 'descent-stairs');
        expect(stairs?.blocked).toBe(false);
    });

    it('picks the nearest northern exit at descent-stairs', () => {
        const game = ravineStairsGame();
        ensureLevelGenerated(game, sunlessScenario, 'citadel_l1', [0], undefined, 'a');
        game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
        projectActiveBlueprintMap(game, [0], { '0': 'descent-stairs' });
        const exits = listRoomExitsForRoom(game, 'descent-stairs');
        const north = exits.filter(e => e.direction === 'n');
        expect(north.length).toBeGreaterThanOrEqual(1);
        expect(north.some(e => e.roomId === 'entry-chamber')).toBe(true);
    });

    it('lists north and south exits at entry-chamber on the tile map', () => {
        const game = ravineStairsGame();
        ensureLevelGenerated(game, sunlessScenario, 'citadel_l1', [0], undefined, 'a');
        game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
        projectActiveBlueprintMap(game, [0], { '0': 'entry-chamber' });
        const byDir = new Map(listRoomExitsForRoom(game, 'entry-chamber').map(e => [e.direction, e]));
        expect(byDir.get('n')?.roomId).toBe('armory');
        expect(byDir.get('s')?.roomId).toBe('descent-stairs');
        expect(byDir.get('w')?.roomId).toBe('trapped-corridor');
        expect(byDir.get('e')?.roomId).toBe('kobold-lair');
    });

    it('lists kobold-lair west at entry-chamber when variant b mirrors east-west layout', () => {
        const game = ravineStairsGame();
        ensureLevelGenerated(game, sunlessScenario, 'citadel_l1', [0], undefined, 'b');
        game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
        projectActiveBlueprintMap(game, [0], { '0': 'entry-chamber' });
        const byDir = new Map(listRoomExitsForRoom(game, 'entry-chamber').map(e => [e.direction, e]));
        expect(byDir.get('w')?.roomId).toBe('kobold-lair');
        expect(byDir.get('e')?.roomId).toBe('trapped-corridor');
    });

    it('lists kobold-lair west at entry-chamber when variant d mirrors east-west layout', () => {
        const game = ravineStairsGame();
        ensureLevelGenerated(game, sunlessScenario, 'citadel_l1', [0], undefined, 'd');
        game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
        projectActiveBlueprintMap(game, [0], { '0': 'entry-chamber' });
        const byDir = new Map(listRoomExitsForRoom(game, 'entry-chamber').map(e => [e.direction, e]));
        expect(byDir.get('w')?.roomId).toBe('kobold-lair');
        expect(byDir.get('e')?.roomId).toBe('trapped-corridor');
        const west = listCompassNavSlotsForRoom(game, 'entry-chamber').find(s => s.direction === 'w');
        expect(west?.exits[0]?.roomId).toBe('kobold-lair');
        expect(west?.status).not.toBe('no_passage');
    });

    it('keeps layout-matched kobold-lair bearing after hydrateCampaignLevels', () => {
        const game = ravineStairsGame();
        ensureLevelGenerated(game, sunlessScenario, 'citadel_l1', [0], undefined, 'd');
        game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
        projectActiveBlueprintMap(game, [0], { '0': 'entry-chamber' });
        hydrateCampaignLevels(game, sunlessScenario);
        const kobold = listRoomExitsForRoom(game, 'entry-chamber').find(e => e.roomId === 'kobold-lair');
        expect(kobold?.direction).toBe('w');
    });

    it('lists at most one exit per compass direction at ravine-stairs', () => {
        const game = ravineStairsGame();
        const exits = listRoomExitsForRoom(game, 'ravine-stairs');
        const dirs = exits.map(e => e.direction).filter(Boolean);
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
        expect(block).toContain('doorStates [{ "from": "armory", "to": "goblin-hall", "open": true }]');
    });
});

describe('listCompassNavSlotsForRoom', () => {
    it('marks open, blocked, and no-passage directions at armory', () => {
        const game = ravineStairsGame();
        ensureLevelGenerated(game, sunlessScenario, 'citadel_l1', [0], undefined, 'a');
        game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
        projectActiveBlueprintMap(game, [0], { '0': 'armory' });
        const slots = listCompassNavSlotsForRoom(game, 'armory');
        expect(slots).toHaveLength(4);
        const open = slots.filter(s => s.status === 'open');
        const blocked = slots.filter(s => s.status === 'blocked');
        const noPassage = slots.filter(s => s.status === 'no_passage');
        expect(open.some(s => s.exits.some(e => e.roomId === 'entry-chamber'))).toBe(true);
        expect(blocked.some(s => s.exits.some(e => e.roomId === 'goblin-hall'))).toBe(true);
        expect(noPassage.length).toBeGreaterThan(0);
        for (const slot of noPassage) expect(slot.exits).toHaveLength(0);
    });

    it('reports a no-passage direction at ravine-stairs', () => {
        const game = ravineStairsGame();
        const slots = listCompassNavSlotsForRoom(game, 'ravine-stairs');
        expect(slots).toHaveLength(4);
        expect(slots.some(s => s.status === 'no_passage')).toBe(true);
        for (const slot of slots) {
            if (slot.status === 'no_passage') expect(slot.exits).toHaveLength(0);
            else expect(slot.exits.length).toBeGreaterThan(0);
        }
    });
});

describe('formatCompassNavForPrompt', () => {
    it('lists all four directions with open, blocked, and no-passage status', () => {
        const game = ravineStairsGame();
        ensureLevelGenerated(game, sunlessScenario, 'citadel_l1', [0], undefined, 'a');
        game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
        projectActiveBlueprintMap(game, [0], { '0': 'armory' });
        const block = formatCompassNavForPrompt(game, 0);
        expect(block).toContain('COMPASS NAV (matches player map buttons — same-level horizontal travel only):');
        expect(block).toMatch(/north:|south:|east:|west:/);
        expect(block).toContain('[map button active]');
        expect(block).toContain('[map button shown but disabled — not passable]');
    });
});

describe('formatSpatialLockForPrompt', () => {
    it('lists solid-wall bearings separately from passable exits', () => {
        const game = ravineStairsGame();
        ensureLevelGenerated(game, sunlessScenario, 'citadel_l1', [0], undefined, 'a');
        game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
        projectActiveBlueprintMap(game, [0], { '0': 'armory' });
        const block = formatSpatialLockForPrompt(game, 0);
        expect(block).toContain('SPATIAL LOCK for armory');
        expect(block).toMatch(/Solid walls only \(never doors/);
        expect(block).toContain('Passable now:');
        expect(block).toContain(
            'If the player opens or travels a solid-wall bearing, narrate failure against stone'
        );
        const slots = listCompassNavSlotsForRoom(game, 'armory');
        for (const slot of slots) {
            if (slot.status === 'no_passage') {
                expect(block.toLowerCase()).toContain(
                    slot.direction === 'n'
                        ? 'north'
                        : slot.direction === 's'
                          ? 'south'
                          : slot.direction === 'e'
                            ? 'east'
                            : 'west'
                );
            }
        }
    });

    it('marks east as solid wall from Supply Hall in Dwarven Outpost', () => {
        const game: GameRecord = {
            gameId: 'supply-hall-spatial-lock',
            status: 'ACTIVE',
            hostSlotIndex: 0,
            maxPlayers: 1,
            players: [{ slotIndex: 0, name: 'Fifi', color: '#f00' }],
            createdAt: Date.now(),
            dnd: {
                scenarioId: 'forge-of-fury',
                sheets: {},
                log: { compressedSummary: '', recentEvents: [] },
                chatTail: [],
                party: { groups: [{ id: 'g0', memberSlots: [0] }], pcToGroup: { '0': 'g0' } }
            }
        };
        const scenario = {
            id: 'forge-of-fury',
            useBlueprintLevels: true,
            startingLevelId: 'dwarven_outpost'
        } as Scenario;
        ensureCampaignLevelsState(game, scenario, [0]);
        ensureLevelGenerated(game, scenario, 'dwarven_outpost', [0], undefined, 'a');
        game.dnd.campaignLevels!.activeLevelId = 'dwarven_outpost';
        projectActiveBlueprintMap(game, [0], { '0': 'supply-hall' });

        const block = formatSpatialLockForPrompt(game, 0);
        expect(block).toContain('SPATIAL LOCK for supply-hall (Supply Hall)');
        expect(block.toLowerCase()).toMatch(/solid walls only[^:]*:.*east/);
        expect(block.toLowerCase()).not.toMatch(/passable now:.*east/);

        const east = listCompassNavSlotsForRoom(game, 'supply-hall').find(s => s.direction === 'e');
        expect(east?.status).toBe('no_passage');
    });
});

describe('exitButtonLabel', () => {
    it('uses compass labels, not destination names', () => {
        const exits: RoomExitView[] = [{ direction: 'w', roomId: 'old-road', label: 'Old Cart Track', blocked: false }];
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

describe('formatMapCreatureTokensForPrompt', () => {
    it('lists presences shown on the player map', () => {
        const block = formatMapCreatureTokensForPrompt({
            locations: {
                'entry-chamber': { id: 'entry-chamber', label: 'Entry Chamber', x: 0, y: 0 }
            },
            connections: [],
            positions: { '0': 'entry-chamber' },
            exploredBySlot: { '0': ['entry-chamber'] },
            presences: {
                'entry-chamber': [{ entityId: 'zombie-1', label: 'Zombie', count: 3 }]
            }
        });
        expect(block).toContain('Zombie');
        expect(block).toContain('×3');
        expect(block).toContain('entry-chamber');
    });

    it('includes creature tokens in exploration map prompt block', () => {
        const map = {
            locations: {
                hall: { id: 'hall', label: 'Hall', x: 0, y: 0 }
            },
            connections: [],
            positions: { '0': 'hall' },
            exploredBySlot: { '0': ['hall'] },
            presences: {
                hall: [{ entityId: 'skel-1', label: 'Skeleton', count: 2 }]
            }
        };
        const block = formatExplorationMapForPrompt(map);
        expect(block).toContain('Map creature tokens');
        expect(block).toContain('Skeleton');
        expect(block).toContain('×2');
    });

    it('filters tokens to the party room', () => {
        const map = {
            locations: {
                hall: { id: 'hall', label: 'Hall', x: 0, y: 0 },
                vault: { id: 'vault', label: 'Vault', x: 1, y: 0 }
            },
            connections: [],
            positions: { '0': 'hall' },
            exploredBySlot: { '0': ['hall', 'vault'] },
            presences: {
                hall: [{ entityId: 'z-1', label: 'Zombie', count: 3 }],
                vault: [{ entityId: 'g-1', label: 'Goblin', count: 1 }]
            }
        };
        const hallOnly = formatMapCreatureTokensAtRoom(map, 'hall');
        expect(hallOnly).toContain('Zombie');
        expect(hallOnly).not.toContain('Goblin');
    });
});
