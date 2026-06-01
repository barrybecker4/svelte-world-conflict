import { describe, it, expect } from 'vitest';
import type { GameRecord } from '../types';
import {
    formatCreatureHeadcountConstraint,
    formatRoomCreaturesForSceneImage,
    matchedNpcEntitiesForRoom,
    roomCreaturesForScene
} from './sceneImageRoomCreatures';

function gameWithOrcCamp(): GameRecord {
    return {
        gameId: 'scene-creatures',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [{ slotIndex: 0, name: 'Bar', color: '#f00' }],
        createdAt: Date.now(),
        dnd: {
            scenarioId: 'forge-of-fury',
            sheets: {},
            log: { compressedSummary: '', recentEvents: [] },
            visualRegistry: {
                wolf: {
                    id: 'wolf',
                    label: 'Wolf',
                    appearance: 'Grey dire wolf with bared fangs.'
                },
                'orc-warrior': {
                    id: 'orc-warrior',
                    label: 'Orc warrior',
                    appearance: 'Green-skinned orc in studded leather.'
                }
            },
            explorationMap: {
                locations: {
                    'orc-war-camp': { id: 'orc-war-camp', label: 'Orc War Camp', x: 0, y: 0 }
                },
                connections: [],
                positions: { '0': 'orc-war-camp' },
                exploredBySlot: { '0': ['orc-war-camp'] },
                presences: {
                    'orc-war-camp': [{ entityId: 'wolf', label: 'Wolf', count: 2 }]
                }
            },
            chatTail: []
        }
    };
}

describe('sceneImageRoomCreatures', () => {
    it('reads wolves from map presences despite Orc War Camp room label', () => {
        const creatures = roomCreaturesForScene(gameWithOrcCamp(), 0);
        expect(creatures).toEqual([{ entityId: 'wolf', label: 'Wolf', count: 2 }]);
    });

    it('formats authoritative creature line for scene image', () => {
        const line = formatRoomCreaturesForSceneImage(gameWithOrcCamp(), 0);
        expect(line).toContain('Wolf ×2');
        expect(line).toContain('Grey dire wolf');
        expect(line).toContain('not creature type');
        expect(line).not.toContain('orc');
    });

    it('matches only registry entries for room creatures', () => {
        const npcs = matchedNpcEntitiesForRoom(gameWithOrcCamp(), 0, new Set(['pc-0']));
        expect(npcs.map((e) => e.id)).toEqual(['wolf']);
    });

    it('formats mandatory living headcount for scene images', () => {
        const line = formatCreatureHeadcountConstraint(gameWithOrcCamp(), 0);
        expect(line).toContain('Enemy headcount');
        expect(line).toContain('exactly 2 living Wolf');
        expect(line).toContain('no additional living');
    });
});
