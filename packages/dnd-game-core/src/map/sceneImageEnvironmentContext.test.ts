import { describe, it, expect } from 'vitest';
import type { ExplorationMap, GameRecord } from '../types';
import {
    buildLocationSceneNote,
    formatPriorLocationSceneNote,
    formatSceneEnvironmentForImage,
    recordLocationSceneNote
} from './sceneImageEnvironmentContext';

function gameWithMap(map: ExplorationMap, scenarioId = 'sunless-citadel'): GameRecord {
    return {
        gameId: 'g',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [{ slotIndex: 0, name: 'P', color: '#f00' }],
        dnd: {
            scenarioId,
            sheets: {},
            log: { compressedSummary: '', recentEvents: [] },
            explorationMap: map,
            chatTail: []
        },
        createdAt: Date.now()
    };
}

describe('formatSceneEnvironmentForImage', () => {
    it('returns undefined when party has no mapped position', () => {
        const game = gameWithMap({
            locations: { hall: { id: 'hall', label: 'Hall', x: 0, y: 0 } },
            connections: [],
            positions: {},
            exploredBySlot: {}
        });
        expect(formatSceneEnvironmentForImage(game, 0)).toBeUndefined();
    });

    it('requires no sky for underground dungeon room', () => {
        const game = gameWithMap({
            locations: {
                'kobold-lair': { id: 'kobold-lair', label: 'Kobold Lair', x: 1, y: 1 }
            },
            connections: [],
            positions: { '0': 'kobold-lair' },
            exploredBySlot: { '0': ['kobold-lair'] },
            regionAppearance: { 'kobold-lair': 'dungeon' },
            locationLevels: { 'kobold-lair': -2 },
            blueprintLevelId: 'citadel_l1'
        });
        const block = formatSceneEnvironmentForImage(game, 0)!;
        expect(block).toContain('Kobold Lair');
        expect(block).toContain('2 levels below surface');
        expect(block).toContain('No visible sky');
        expect(block).toContain('kobold-lair');
    });

    it('allows open sky for outdoor surface room', () => {
        const game = gameWithMap({
            locations: {
                'ravine-stairs': {
                    id: 'ravine-stairs',
                    label: 'Ravine Stairs',
                    x: 0,
                    y: 0
                }
            },
            connections: [],
            positions: { '0': 'ravine-stairs' },
            exploredBySlot: { '0': ['ravine-stairs'] },
            regionAppearance: { 'ravine-stairs': 'outdoor' },
            locationLevels: { 'ravine-stairs': 0 }
        });
        const block = formatSceneEnvironmentForImage(game, 0)!;
        expect(block).toContain('Open sky');
        expect(block).not.toContain('No visible sky');
    });
});

describe('locationSceneNotes', () => {
    it('records and formats prior room look', () => {
        const map: ExplorationMap = {
            locations: { hall: { id: 'hall', label: 'Entry Hall', x: 0, y: 0 } },
            connections: [],
            positions: { '0': 'hall' },
            exploredBySlot: { '0': ['hall'] },
            regionAppearance: { hall: 'dungeon' },
            locationLevels: { hall: -1 }
        };
        const game = gameWithMap(map);
        recordLocationSceneNote(game, 0, 'torchlit corridor fight');
        expect(game.dnd.locationSceneNotes?.hall).toContain('Entry Hall');
        expect(game.dnd.locationSceneNotes?.hall).toContain('torchlit');
        const prior = formatPriorLocationSceneNote(game, 'hall');
        expect(prior).toContain('Return to this place');
        expect(prior).toContain('match prior established look');
    });

    it('buildLocationSceneNote caps length', () => {
        const map: ExplorationMap = {
            locations: { hall: { id: 'hall', label: 'Hall', x: 0, y: 0 } },
            connections: [],
            positions: { '0': 'hall' },
            exploredBySlot: { '0': ['hall'] },
            regionAppearance: { hall: 'dungeon' }
        };
        const game = gameWithMap(map);
        const long = 'x'.repeat(300);
        const note = buildLocationSceneNote(game, 0, long)!;
        expect(note.length).toBeLessThanOrEqual(200);
    });
});
