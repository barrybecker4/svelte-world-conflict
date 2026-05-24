import { describe, it, expect } from 'vitest';
import { createExplorationMap, applyMapUpdate } from './explorationMap';
import {
    TILE_FLOOR,
    deriveGridFromGraph,
    ensureMapHasGrid,
    getTile,
    regionCenter,
    visibleTileIndicesForSlot
} from './explorationMapGrid';
import { graphOffset } from './mapDirections';

describe('explorationMapGrid', () => {
    it('carves starting region on new map', () => {
        const map = createExplorationMap([0], {
            id: 'start',
            label: 'Ravine Stairs',
            x: 0,
            y: 0
        })!;
        expect(map.grid).toBeDefined();
        expect(map.regions?.start).toBeDefined();
        const r = map.regions!.start!;
        expect(getTile(map.grid!, r.x + 1, r.y + 1)).toBe(TILE_FLOOR);
    });

    it('carves connected room on discover', () => {
        const map = createExplorationMap([0], {
            id: 'start',
            label: 'Start',
            x: 0,
            y: 0
        })!;
        applyMapUpdate(
            map,
            {
                discover: [{ id: 'east-hall', label: 'East Hall', connectFrom: 'start' }],
                move: [{ slot: '0', locationId: 'east-hall' }]
            },
            [0]
        );
        expect(map.regions!['east-hall']).toBeDefined();
        expect(map.positions['0']).toBe('east-hall');
        const hallCenter = regionCenter(map.regions!['east-hall']!);
        expect(getTile(map.grid!, Math.floor(hallCenter.x), Math.floor(hallCenter.y))).toBe(
            TILE_FLOOR
        );
    });

    it('derives grid for legacy graph-only map', () => {
        const map = createExplorationMap([0], { id: 'start', label: 'Start', x: 0, y: 0 })!;
        delete map.grid;
        delete map.regions;
        applyMapUpdate(
            map,
            { discover: [{ id: 'b', label: 'Room B', connectFrom: 'start' }] },
            [0]
        );
        map.grid = undefined;
        map.regions = undefined;
        ensureMapHasGrid(map);
        expect(map.grid).toBeDefined();
        expect(Object.keys(map.regions!).length).toBeGreaterThanOrEqual(2);
    });

    it('fog hides unexplored regions for slot', () => {
        const map = createExplorationMap([0, 1], {
            id: 'start',
            label: 'Starting Meadow',
            x: 0,
            y: 0,
            appearance: 'outdoor'
        })!;
        map.exploredBySlot['1'] = ['start'];
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'east',
                        label: 'East Glade',
                        connectFrom: 'start',
                        connectDirection: 'e',
                        appearance: 'outdoor'
                    }
                ],
                move: [{ slot: '0', locationId: 'east' }]
            },
            [0]
        );
        expect(map.exploredBySlot['0']).toContain('east');
        expect(map.exploredBySlot['1']).not.toContain('east');
        const visible0 = visibleTileIndicesForSlot(map, 0);
        const visible1 = visibleTileIndicesForSlot(map, 1);
        expect(visible0.size).toBeGreaterThan(0);
        expect(visible1.size).toBeLessThan(visible0.size);
    });

    it('deriveGridFromGraph places all locations', () => {
        const map = createExplorationMap([0], { id: 'a', label: 'A', x: 0, y: 0 })!;
        map.locations['b'] = { id: 'b', label: 'B', x: 3, y: 0 };
        map.connections.push({ from: 'a', to: 'b' });
        map.grid = undefined;
        map.regions = undefined;
        deriveGridFromGraph(map);
        expect(map.regions!.a).toBeDefined();
        expect(map.regions!.b).toBeDefined();
    });

    it('deriveGridFromGraph respects graph east offset on the tile grid', () => {
        const map = createExplorationMap([0], { id: 'a', label: 'A', x: 0, y: 0 })!;
        const east = graphOffset('e', 3);
        map.locations['b'] = { id: 'b', label: 'B', x: east.dx, y: east.dy };
        map.connections.push({ from: 'a', to: 'b' });
        map.grid = undefined;
        map.regions = undefined;
        deriveGridFromGraph(map);
        const aCenter = regionCenter(map.regions!.a!);
        const bCenter = regionCenter(map.regions!.b!);
        expect(bCenter.x).toBeGreaterThan(aCenter.x);
        expect(Math.abs(bCenter.y - aCenter.y)).toBeLessThan(4);
    });

    it('places north room with south entrance back to parent and keeps both visible', () => {
        const map = createExplorationMap([0], {
            id: 'ravine-stairs',
            label: 'Ravine Stairs',
            x: 0,
            y: 0
        })!;
        map.landmarks = { 'ravine-stairs': [{ kind: 'stairs' }] };
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'base-corridor',
                        label: 'Citadel Corridor',
                        connectFrom: 'ravine-stairs',
                        connectDirection: 's'
                    }
                ],
                move: [{ slot: '0', locationId: 'base-corridor' }]
            },
            [0],
            'Bar\ndescend to the bottom\nAt the base of the stairs, Bar finds a narrow corridor.'
        );
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'north-chamber',
                        label: 'North Chamber',
                        connectFrom: 'base-corridor',
                        connectDirection: 'n'
                    }
                ],
                move: [{ slot: '0', locationId: 'north-chamber' }]
            },
            [0],
            'Bar\ngo through the door to the north\nBar steps into a larger chamber.'
        );

        const parent = map.regions!['base-corridor']!;
        const child = map.regions!['north-chamber']!;
        expect(child.y).toBeLessThan(parent.y);

        const doorKey = ['base-corridor', 'north-chamber'].sort().join('|');
        const door = map.doorTiles?.[doorKey];
        expect(door).toBeDefined();
        expect(door!.y).toBeGreaterThanOrEqual(child.y + child.h - 1);
        expect(door!.y).toBeLessThanOrEqual(parent.y);

        expect(map.exploredBySlot['0']).toEqual(
            expect.arrayContaining(['base-corridor', 'north-chamber'])
        );
        const visible = visibleTileIndicesForSlot(map, 0);
        const parentTiles = (parent.w + 2) * (parent.h + 2);
        const childTiles = (child.w + 2) * (child.h + 2);
        expect(visible.size).toBeGreaterThan(Math.min(parentTiles, childTiles));
    });

    it('expands grid when exploring repeatedly west', () => {
        const map = createExplorationMap([0], {
            id: 'start',
            label: 'Start',
            x: 0,
            y: 0
        })!;
        let parent = 'start';
        for (let i = 0; i < 14; i++) {
            const id = `west-${i}`;
            applyMapUpdate(
                map,
                {
                    discover: [
                        {
                            id,
                            label: `West Room ${i}`,
                            connectFrom: parent,
                            connectDirection: 'w'
                        }
                    ]
                },
                [0]
            );
            parent = id;
        }
        const start = regionCenter(map.regions!.start!);
        const farWest = regionCenter(map.regions![parent]!);
        expect(farWest.x).toBeLessThan(start.x);
        expect(map.grid!.width).toBeGreaterThanOrEqual(120);
    });
});
