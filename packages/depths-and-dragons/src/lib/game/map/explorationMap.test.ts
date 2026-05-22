import { describe, it, expect } from 'vitest';
import type { GameRecord } from '../types';
import {
    applyMapUpdate,
    buildMapViewForSlot,
    createExplorationMap,
    MIN_NODE_DISTANCE,
    separateOverlappingLocations,
    shareExplorationAmongSlots
} from './explorationMap';
import { createUnifiedPartyLayout } from '../party/partyLayout';
import { parseBookkeepingDiff } from '../bookkeeping/bookkeeping';
import { applyBookkeepingDiff, shareExplorationOnPartyRegroup } from '../sheet/sheetUpdates';

function gameWithMap(slots: number[] = [0, 1]): GameRecord {
    const map = createExplorationMap(slots, {
        id: 'start',
        label: 'Start',
        x: 0,
        y: 0
    })!;
    return {
        gameId: 'g',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [
            { slotIndex: 0, name: 'A', color: '#f00' },
            { slotIndex: 1, name: 'B', color: '#0f0' }
        ],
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
                },
                '1': {
                    id: 's1',
                    ownerSlot: 1,
                    name: 'B',
                    class: 'Rogue',
                    race: 'Human',
                    gender: 'Male',
                    level: 1,
                    hp: { current: 8, max: 8 },
                    ac: 12,
                    abilities: { STR: 10, DEX: 14, CON: 10, INT: 10, WIS: 10, CHA: 10 },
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
            party: createUnifiedPartyLayout(slots),
            explorationMap: map,
            chatTail: []
        },
        createdAt: Date.now()
    };
}

describe('explorationMap', () => {
    it('tracks per-slot exploration when groups witness different areas', () => {
        const game = gameWithMap();
        const map = game.dnd.explorationMap!;

        applyMapUpdate(
            map,
            {
                discover: [{ id: 'east-hall', label: 'East Hall', connectFrom: 'start' }],
                move: [{ slot: '0', locationId: 'east-hall' }]
            },
            [0]
        );

        expect(map.exploredBySlot['0']).toContain('east-hall');
        expect(map.exploredBySlot['1']).not.toContain('east-hall');

        const view0 = buildMapViewForSlot(map, 0, game.dnd.sheets, game.players);
        const view1 = buildMapViewForSlot(map, 1, game.dnd.sheets, game.players);
        expect(view0.locations.map((l) => l.id).sort()).toEqual(['east-hall', 'start']);
        expect(view1.locations.map((l) => l.id)).toEqual(['start']);
    });

    it('shares explored regions when the party regroups', () => {
        const game = gameWithMap();
        const map = game.dnd.explorationMap!;

        applyMapUpdate(
            map,
            { discover: [{ id: 'east-hall', label: 'East Hall', connectFrom: 'start' }] },
            [0]
        );
        applyMapUpdate(
            map,
            { discover: [{ id: 'west-cave', label: 'West Cave', connectFrom: 'start' }] },
            [1]
        );

        shareExplorationAmongSlots(map, ['0', '1']);

        expect(map.exploredBySlot['0']).toEqual(
            expect.arrayContaining(['east-hall', 'west-cave', 'start'])
        );
        expect(map.exploredBySlot['1']).toEqual(
            expect.arrayContaining(['east-hall', 'west-cave', 'start'])
        );
    });

    it('applies mapUpdate from bookkeeping on the active thread', () => {
        const game = gameWithMap([0]);
        game.dnd.party = {
            groups: [
                {
                    id: 'g0',
                    memberSlots: [0],
                    threadId: 'thread-a',
                    visibleThreadIds: ['thread-a']
                }
            ]
        };
        const diff = parseBookkeepingDiff({
            mapUpdate: {
                discover: [{ id: 'crypt', label: 'Crypt', connectFrom: 'start' }],
                move: [{ slot: '0', locationId: 'crypt' }]
            }
        });
        applyBookkeepingDiff(game, diff!, Date.now(), 'thread-a');
        expect(game.dnd.explorationMap!.positions['0']).toBe('crypt');
        expect(game.dnd.explorationMap!.exploredBySlot['0']).toContain('crypt');
    });

    it('shares map on partyRegroup via bookkeeping', () => {
        const game = gameWithMap();
        game.dnd.party = {
            groups: [
                {
                    id: 'g0',
                    memberSlots: [0],
                    threadId: 't0',
                    visibleThreadIds: ['t0']
                },
                {
                    id: 'g1',
                    memberSlots: [1],
                    threadId: 't1',
                    visibleThreadIds: ['t1']
                }
            ]
        };
        applyMapUpdate(
            game.dnd.explorationMap!,
            { discover: [{ id: 'east-hall', label: 'East Hall', connectFrom: 'start' }] },
            [0]
        );
        applyMapUpdate(
            game.dnd.explorationMap!,
            { discover: [{ id: 'west-cave', label: 'West Cave', connectFrom: 'start' }] },
            [1]
        );

        const diff = parseBookkeepingDiff({ partyRegroup: true });
        applyBookkeepingDiff(game, diff!, Date.now(), 't0', {
            narrative: 'The party meets back at the fork and waits together.',
            playerTurns: 'We regroup at the fork.'
        });

        expect(game.dnd.party!.groups).toHaveLength(1);
        expect(game.dnd.explorationMap!.exploredBySlot['0']).toContain('west-cave');
        expect(game.dnd.explorationMap!.exploredBySlot['1']).toContain('east-hall');
    });

    it('shareExplorationOnPartyRegroup unions all slot knowledge', () => {
        const game = gameWithMap();
        game.dnd.explorationMap!.exploredBySlot['0'] = ['start', 'a'];
        game.dnd.explorationMap!.exploredBySlot['1'] = ['start', 'b'];
        shareExplorationOnPartyRegroup(game);
        expect(game.dnd.explorationMap!.exploredBySlot['0']).toEqual(
            expect.arrayContaining(['a', 'b', 'start'])
        );
    });

    it('separates discovers that use junk 0,0 coordinates', () => {
        const map = createExplorationMap([0], { id: 'start', label: 'Start', x: 0, y: 0 })!;
        applyMapUpdate(
            map,
            {
                discover: [
                    { id: 'a', label: 'A', x: 0, y: 0 },
                    { id: 'b', label: 'B', x: 0, y: 0 }
                ]
            },
            [0]
        );
        const a = map.locations['a']!;
        const b = map.locations['b']!;
        expect(locationDistance(a, b)).toBeGreaterThanOrEqual(MIN_NODE_DISTANCE);
    });

    it('places sibling branches from connectFrom at distinct coordinates', () => {
        const map = createExplorationMap([0], { id: 'start', label: 'Start', x: 0, y: 0 })!;
        applyMapUpdate(
            map,
            { discover: [{ id: 'east', label: 'East', connectFrom: 'start' }] },
            [0]
        );
        applyMapUpdate(
            map,
            { discover: [{ id: 'west', label: 'West', connectFrom: 'start' }] },
            [0]
        );
        const east = map.locations['east']!;
        const west = map.locations['west']!;
        expect(locationDistance(east, west)).toBeGreaterThanOrEqual(MIN_NODE_DISTANCE);
        expect(locationDistance(east, map.locations['start']!)).toBeGreaterThanOrEqual(
            MIN_NODE_DISTANCE
        );
    });

    it('separateOverlappingLocations nudges stacked nodes apart', () => {
        const map = createExplorationMap([0], { id: 'start', label: 'Start', x: 0, y: 0 })!;
        map.locations['b'] = { id: 'b', label: 'B', x: 0, y: 0 };
        separateOverlappingLocations(map);
        expect(locationDistance(map.locations['start']!, map.locations['b']!)).toBeGreaterThanOrEqual(
            MIN_NODE_DISTANCE
        );
    });
});

function locationDistance(
    a: { x: number; y: number },
    b: { x: number; y: number }
): number {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

