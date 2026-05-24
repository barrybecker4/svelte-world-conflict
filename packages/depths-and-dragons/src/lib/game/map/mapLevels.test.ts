import { describe, it, expect } from 'vitest';
import { applyMapUpdate, buildMapViewForSlot, createExplorationMap, prepareExplorationMapForRender } from './explorationMap';
import { visibleTileIndicesForSlot } from './explorationMapGrid';
import { locationMapLevel, reconcileLocationLevels } from './mapLevels';
import type { GameRecord } from '../types';

const opening =
    'A narrow ravine opens into a grove where twisted trees lean over cracked stone. A worn stair descends into darkness.';

function minimalGame(map: NonNullable<GameRecord['dnd']['explorationMap']>): GameRecord {
    return {
        gameId: 'g',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [{ slotIndex: 0, name: 'A', color: '#f00' }],
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: {
                '0': {
                    id: 's0',
                    ownerSlot: 0,
                    name: 'A',
                    class: 'Fighter',
                    race: 'Human',
                    gender: 'Male',
                    level: 1,
                    hp: { current: 10, max: 10 },
                    ac: 14,
                    abilities: { STR: 14, DEX: 10, CON: 12, INT: 10, WIS: 10, CHA: 10 },
                    savingThrows: [],
                    skills: [],
                    inventory: [],
                    spells: [],
                    spellSlots: { byLevel: {} },
                    languages: ['Common'],
                    features: [],
                    conditions: [],
                    xp: 0,
                    gold: 0,
                    notes: ''
                }
            },
            log: { compressedSummary: '', recentEvents: [] },
            explorationMap: map,
            chatTail: []
        },
        createdAt: Date.now()
    };
}

describe('mapLevels', () => {
    it('starts ravine at surface level 0', () => {
        const map = createExplorationMap(
            [0],
            { id: 'ravine-stairs', label: 'Ravine Stairs', x: 0, y: 0 },
            opening
        )!;
        expect(locationMapLevel(map, 'ravine-stairs')).toBe(0);
    });

    it('assigns dungeon rooms below outdoor parent', () => {
        const map = createExplorationMap(
            [0],
            { id: 'ravine-stairs', label: 'Ravine Stairs', x: 0, y: 0 },
            opening
        )!;
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'south-chamber',
                        label: 'South Chamber',
                        connectFrom: 'ravine-stairs',
                        connectDirection: 's'
                    }
                ],
                move: [{ slot: '0', locationId: 'south-chamber' }]
            },
            [0]
        );
        expect(locationMapLevel(map, 'south-chamber')).toBe(-1);
    });

    it('hides surface ravine when party is on a lower level', () => {
        const map = createExplorationMap(
            [0],
            { id: 'ravine-stairs', label: 'Ravine Stairs', x: 0, y: 0 },
            opening
        )!;
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'south-chamber',
                        label: 'South Chamber',
                        connectFrom: 'ravine-stairs',
                        connectDirection: 's'
                    },
                    {
                        id: 'north-chamber',
                        label: 'North Chamber',
                        connectFrom: 'ravine-stairs',
                        connectDirection: 'n'
                    },
                    {
                        id: 'west-chamber',
                        label: 'West Chamber',
                        connectFrom: 'ravine-stairs',
                        connectDirection: 'w'
                    }
                ],
                move: [{ slot: '0', locationId: 'south-chamber' }]
            },
            [0]
        );
        const game = minimalGame(map);
        const view = buildMapViewForSlot(map, 0, game.dnd.sheets, game.players);
        expect(view.locations.map((l) => l.id)).toEqual(['south-chamber']);
        expect(map.exploredBySlot['0']).toContain('ravine-stairs');
    });

    it('shows only the entered sibling room, not other discovered branches', () => {
        const map = createExplorationMap(
            [0],
            { id: 'ravine-stairs', label: 'Ravine Stairs', x: 0, y: 0 },
            opening
        )!;
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'south-chamber',
                        label: 'South Chamber',
                        connectFrom: 'ravine-stairs',
                        connectDirection: 's'
                    },
                    {
                        id: 'north-chamber',
                        label: 'North Chamber',
                        connectFrom: 'ravine-stairs',
                        connectDirection: 'n'
                    }
                ],
                move: [{ slot: '0', locationId: 'south-chamber' }]
            },
            [0]
        );
        expect(map.exploredBySlot['0']).not.toContain('north-chamber');
        const visible = visibleTileIndicesForSlot(map, 0);
        const regions = map.regions!;
        const southTiles = new Set<number>();
        for (let y = regions['south-chamber']!.y - 1; y <= regions['south-chamber']!.y + regions['south-chamber']!.h; y++) {
            for (let x = regions['south-chamber']!.x - 1; x <= regions['south-chamber']!.x + regions['south-chamber']!.w; x++) {
                southTiles.add(y * map.grid!.width + x);
            }
        }
        for (const idx of southTiles) {
            expect(visible.has(idx)).toBe(true);
        }
        const northCenter = regions['north-chamber']!;
        const northIdx =
            (northCenter.y + 1) * map.grid!.width + (northCenter.x + 1);
        expect(visible.has(northIdx)).toBe(false);
    });

    it('shows surface ravine again after ascending from the dungeon', () => {
        const map = createExplorationMap(
            [0],
            { id: 'ravine-stairs', label: 'Ravine Stairs', x: 0, y: 0 },
            opening
        )!;
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'south-chamber',
                        label: 'South Chamber',
                        connectFrom: 'ravine-stairs',
                        connectDirection: 's'
                    }
                ],
                move: [{ slot: '0', locationId: 'south-chamber' }]
            },
            [0]
        );
        applyMapUpdate(map, { move: [{ slot: '0', locationId: 'ravine-stairs' }] }, [0]);
        const game = minimalGame(map);
        const view = buildMapViewForSlot(map, 0, game.dnd.sheets, game.players);
        expect(view.locations.map((l) => l.id)).toContain('ravine-stairs');
        expect(view.locations.map((l) => l.id)).not.toContain('south-chamber');
    });

    it('hides surface when descending from cavern ravine floor to indoor chamber', () => {
        const map = createExplorationMap(
            [0],
            { id: 'ravine-stairs', label: 'Ravine Stairs', x: 0, y: 0 },
            opening
        )!;
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'ravine-stairs-e-passage',
                        label: 'East Passage',
                        connectFrom: 'ravine-stairs',
                        connectDirection: 'e',
                        appearance: 'outdoor'
                    }
                ],
                move: [{ slot: '0', locationId: 'ravine-stairs-e-passage' }]
            },
            [0]
        );
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'ravine-floor',
                        label: 'Ravine Floor',
                        appearance: 'cavern',
                        connectFrom: 'ravine-stairs-e-passage',
                        connectDirection: 'e'
                    }
                ],
                move: [{ slot: '0', locationId: 'ravine-floor' }]
            },
            [0]
        );
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'entry-chamber',
                        label: 'Entry Chamber',
                        connectFrom: 'ravine-floor',
                        connectDirection: 's'
                    }
                ],
                move: [{ slot: '0', locationId: 'entry-chamber' }]
            },
            [0]
        );
        expect(locationMapLevel(map, 'entry-chamber')).toBe(-1);
        const game = minimalGame(map);
        const view = buildMapViewForSlot(map, 0, game.dnd.sheets, game.players);
        expect(view.locations.map((l) => l.id)).toEqual(['entry-chamber']);
    });

    it('reconciles existing indoor rooms that were left on the surface level', () => {
        const map = createExplorationMap(
            [0],
            { id: 'ravine-stairs', label: 'Ravine Stairs', x: 0, y: 0 },
            opening
        )!;
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'entry-chamber',
                        label: 'Entry Chamber',
                        connectFrom: 'ravine-stairs',
                        connectDirection: 's'
                    }
                ],
                move: [{ slot: '0', locationId: 'entry-chamber' }]
            },
            [0]
        );
        map.locationLevels!['entry-chamber'] = 0;
        map.positions['0'] = 'entry-chamber';
        reconcileLocationLevels(map);
        expect(locationMapLevel(map, 'entry-chamber')).toBe(-1);
        const game = minimalGame(map);
        const view = buildMapViewForSlot(map, 0, game.dnd.sheets, game.players);
        expect(view.locations.map((l) => l.id)).toEqual(['entry-chamber']);
    });

    it('renders east passage as outdoor when connected to outdoor ravine at same level', () => {
        const map = createExplorationMap(
            [0],
            { id: 'ravine-stairs', label: 'Ravine Stairs', x: 0, y: 0 },
            opening
        )!;
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'ravine-stairs-e-passage',
                        label: 'East Passage',
                        connectFrom: 'ravine-stairs',
                        connectDirection: 'e'
                    }
                ],
                move: [{ slot: '0', locationId: 'ravine-stairs-e-passage' }]
            },
            [0]
        );
        const game = minimalGame(map);
        const view = buildMapViewForSlot(map, 0, game.dnd.sheets, game.players);
        expect(view.regionAppearance['ravine-stairs-e-passage']).toBe('outdoor');
        expect(locationMapLevel(map, 'ravine-stairs-e-passage')).toBe(0);
    });

    it('descending to citadel corridor hides surface and renders as dungeon', () => {
        const map = createExplorationMap(
            [0],
            { id: 'ravine-stairs', label: 'Ravine Stairs', x: 0, y: 0 },
            opening
        )!;
        map.landmarks = { 'ravine-stairs': [{ kind: 'stairs' }] };
        const narrative =
            'You find yourselves standing at the base of the stair, facing a large stone door. Beyond the doorway lies a narrow corridor, approximately 10 feet wide, with a low ceiling of about 7 feet. Cobweb-covered tapestries line the walls.';
        const playerTurns = 'Barry\ndescend to bottom';
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'citadel-corridor',
                        label: 'Citadel Corridor',
                        connectFrom: 'ravine-stairs',
                        connectDirection: 's'
                    }
                ],
                move: [{ slot: '0', locationId: 'citadel-corridor' }]
            },
            [0],
            `${playerTurns}\n${narrative}`
        );
        expect(locationMapLevel(map, 'citadel-corridor')).toBe(-1);
        expect(map.regionAppearance?.['citadel-corridor']).toBe('dungeon');
        const game = minimalGame(map);
        const view = buildMapViewForSlot(map, 0, game.dnd.sheets, game.players);
        expect(view.locations.map((l) => l.id)).toEqual(['citadel-corridor']);
        expect(view.regionAppearance['citadel-corridor']).toBe('dungeon');
    });

    it('reconciles adjacent indoor rooms onto the same dungeon level', () => {
        const map = createExplorationMap(
            [0],
            { id: 'ravine-stairs', label: 'Ravine Stairs', x: 0, y: 0 },
            opening
        )!;
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'base-corridor',
                        label: 'Citadel Corridor',
                        connectFrom: 'ravine-stairs',
                        connectDirection: 's'
                    },
                    {
                        id: 'north-chamber',
                        label: 'North Chamber',
                        connectFrom: 'base-corridor',
                        connectDirection: 'n'
                    }
                ],
                move: [{ slot: '0', locationId: 'north-chamber' }]
            },
            [0]
        );
        map.locationLevels!['base-corridor'] = 0;
        map.locationLevels!['north-chamber'] = -1;
        reconcileLocationLevels(map);
        expect(locationMapLevel(map, 'base-corridor')).toBe(-1);
        expect(locationMapLevel(map, 'north-chamber')).toBe(-1);
    });

    it('reconciles mislabeled outdoor appearance after descending into citadel', () => {
        const map = createExplorationMap(
            [0],
            { id: 'ravine-stairs', label: 'Ravine Stairs', x: 0, y: 0 },
            opening
        )!;
        map.landmarks = { 'ravine-stairs': [{ kind: 'stairs' }] };
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'bottom-of-the-ravine',
                        label: 'Bottom Of The Ravine',
                        connectFrom: 'ravine-stairs',
                        connectDirection: 's',
                        appearance: 'outdoor'
                    }
                ],
                move: [{ slot: '0', locationId: 'bottom-of-the-ravine' }]
            },
            [0]
        );
        map.locationLevels!['bottom-of-the-ravine'] = 0;
        map.positions['0'] = 'bottom-of-the-ravine';
        reconcileLocationLevels(map);
        expect(locationMapLevel(map, 'bottom-of-the-ravine')).toBe(-1);
        expect(map.regionAppearance?.['bottom-of-the-ravine']).toBe('dungeon');
        const game = minimalGame(map);
        const view = buildMapViewForSlot(map, 0, game.dnd.sheets, game.players);
        expect(view.locations.map((l) => l.id)).toEqual(['bottom-of-the-ravine']);
    });

    it('shows all explored dungeon rooms on the same level', () => {
        const map = createExplorationMap(
            [0],
            { id: 'ravine-stairs', label: 'Ravine Stairs', x: 0, y: 0 },
            opening
        )!;
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'entry-chamber',
                        label: 'Entry Chamber',
                        connectFrom: 'ravine-stairs',
                        connectDirection: 's'
                    }
                ],
                move: [{ slot: '0', locationId: 'entry-chamber' }]
            },
            [0]
        );
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'second-chamber',
                        label: 'Second Chamber',
                        connectFrom: 'entry-chamber',
                        connectDirection: 'e'
                    }
                ],
                move: [{ slot: '0', locationId: 'second-chamber' }]
            },
            [0]
        );
        applyMapUpdate(map, { move: [{ slot: '0', locationId: 'entry-chamber' }] }, [0]);
        const game = minimalGame(map);
        const view = buildMapViewForSlot(map, 0, game.dnd.sheets, game.players);
        expect(view.locations.map((l) => l.id).sort()).toEqual(
            ['entry-chamber', 'second-chamber'].sort()
        );
    });

    it('hides explored dungeon rooms after returning to the surface', () => {
        const map = createExplorationMap(
            [0],
            { id: 'ravine-stairs', label: 'Ravine Stairs', x: 0, y: 0 },
            opening
        )!;
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'entry-chamber',
                        label: 'Entry Chamber',
                        connectFrom: 'ravine-stairs',
                        connectDirection: 's'
                    },
                    {
                        id: 'second-chamber',
                        label: 'Second Chamber',
                        connectFrom: 'entry-chamber',
                        connectDirection: 'e'
                    }
                ],
                move: [{ slot: '0', locationId: 'second-chamber' }]
            },
            [0]
        );
        applyMapUpdate(map, { move: [{ slot: '0', locationId: 'ravine-stairs' }] }, [0]);
        const game = minimalGame(map);
        const view = buildMapViewForSlot(map, 0, game.dnd.sheets, game.players);
        expect(view.locations.map((l) => l.id)).toContain('ravine-stairs');
        expect(view.locations.map((l) => l.id)).not.toContain('entry-chamber');
        expect(view.locations.map((l) => l.id)).not.toContain('second-chamber');
    });

    it('hides surface after descending and going east laterally in dungeon', () => {
        const map = createExplorationMap(
            [0],
            { id: 'ravine-stairs', label: 'Ravine Stairs', x: 0, y: 0 },
            opening
        )!;
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'corridor-fork',
                        label: 'Corridor Fork',
                        connectFrom: 'ravine-stairs',
                        connectDirection: 's'
                    }
                ],
                move: [{ slot: '0', locationId: 'corridor-fork' }]
            },
            [0],
            'Barry\ndescend to bottom\nAs Barry makes his way down the creaking stair, the air grows colder. He finds himself in a damp, dimly lit corridor lined with crumbling stonework. The passage forks into two distinct paths.'
        );
        expect(locationMapLevel(map, 'corridor-fork')).toBe(-1);
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'eastern-passage',
                        label: 'Eastern Passage',
                        connectFrom: 'corridor-fork',
                        connectDirection: 'w',
                        appearance: 'outdoor'
                    }
                ],
                move: [{ slot: '0', locationId: 'eastern-passage' }]
            },
            [0],
            'Barry\ngo east\nAs Barry heads east, the corridor stretches out before him, lined with dusty cobwebs. The air is heavy with the scent of rot and mold, and the flickering torches cast eerie shadows on the walls.'
        );
        expect(locationMapLevel(map, 'eastern-passage')).toBe(-1);
        expect(map.regionAppearance?.['eastern-passage']).toBe('dungeon');
        const easternConn = map.connections.find(
            (c) =>
                (c.from === 'corridor-fork' && c.to === 'eastern-passage') ||
                (c.from === 'eastern-passage' && c.to === 'corridor-fork')
        );
        expect(easternConn).toBeDefined();
        const game = minimalGame(map);
        const view = buildMapViewForSlot(map, 0, game.dnd.sheets, game.players);
        expect(view.locations.map((l) => l.id).sort()).toEqual(
            ['corridor-fork', 'eastern-passage'].sort()
        );
        expect(view.locations.map((l) => l.id)).not.toContain('ravine-stairs');
    });

    it('hides surface after descend when LLM emits outdoor appearance without stairs landmark', () => {
        const map = createExplorationMap(
            [0],
            { id: 'ravine-stairs', label: 'Ravine Stairs', x: 0, y: 0 },
            opening
        )!;
        const playerTurns = 'Barry\ndescend to the bottom of the ravine';
        const narrative =
            'Barry and Bi pick their way down the worn stair into the gloom below. The air grows cool and damp.';
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'bottom-of-the-ravine',
                        label: 'Bottom Of The Ravine',
                        connectFrom: 'ravine-stairs',
                        connectDirection: 's',
                        appearance: 'outdoor'
                    }
                ],
                move: [{ slot: '0', locationId: 'bottom-of-the-ravine' }]
            },
            [0],
            `${playerTurns}\n${narrative}`
        );
        expect(locationMapLevel(map, 'bottom-of-the-ravine')).toBe(-1);
        const game = minimalGame(map);
        const view = buildMapViewForSlot(map, 0, game.dnd.sheets, game.players);
        expect(view.locations.map((l) => l.id)).toEqual(['bottom-of-the-ravine']);
        expect(view.locations.map((l) => l.id)).not.toContain('ravine-stairs');
    });

    it('shows previous citadel chamber when traveling east without returning', () => {
        const map = createExplorationMap(
            [0],
            { id: 'ravine-stairs', label: 'Ravine Stairs', x: 0, y: 0 },
            opening
        )!;
        map.landmarks = { 'ravine-stairs': [{ kind: 'stairs' }] };
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'citadel-corridor',
                        label: 'Citadel Corridor',
                        connectFrom: 'ravine-stairs',
                        connectDirection: 's'
                    }
                ],
                move: [{ slot: '0', locationId: 'citadel-corridor' }]
            },
            [0],
            'Barry\ndescend to bottom\nYou descend into the citadel corridor.'
        );
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'east-chamber',
                        label: 'East Chamber',
                        connectFrom: 'citadel-corridor',
                        connectDirection: 'e'
                    }
                ],
                move: [{ slot: '0', locationId: 'east-chamber' }]
            },
            [0],
            'Barry\ngo east\nYou enter an east chamber.'
        );
        const game = minimalGame(map);
        const view = buildMapViewForSlot(map, 0, game.dnd.sheets, game.players);
        expect(view.locations.map((l) => l.id).sort()).toEqual(
            ['citadel-corridor', 'east-chamber'].sort()
        );
    });

    it('backfills missing parent room on render when level was mis-assigned', () => {
        const map = createExplorationMap(
            [0],
            { id: 'ravine-stairs', label: 'Ravine Stairs', x: 0, y: 0 },
            opening
        )!;
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'citadel-corridor',
                        label: 'Citadel Corridor',
                        connectFrom: 'ravine-stairs',
                        connectDirection: 's'
                    },
                    {
                        id: 'east-chamber',
                        label: 'East Chamber',
                        connectFrom: 'citadel-corridor',
                        connectDirection: 'e'
                    }
                ],
                move: [{ slot: '0', locationId: 'east-chamber' }]
            },
            [0]
        );
        map.exploredBySlot['0'] = ['east-chamber'];
        map.locationLevels!['citadel-corridor'] = 0;
        map.locationLevels!['east-chamber'] = -1;
        prepareExplorationMapForRender(map);
        const game = minimalGame(map);
        const view = buildMapViewForSlot(map, 0, game.dnd.sheets, game.players);
        expect(view.locations.map((l) => l.id).sort()).toEqual(
            ['citadel-corridor', 'east-chamber'].sort()
        );
    });
});
