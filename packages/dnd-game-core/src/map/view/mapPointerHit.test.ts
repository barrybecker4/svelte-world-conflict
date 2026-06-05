import { describe, it, expect } from 'vitest';
import { createExplorationMap, applyMapUpdate, buildMapViewForSlot } from '../explorationMap';
import { hitTestMapPointer } from './mapPointerHit';
import type { GameRecord } from '../../types';

function minimalGame(map: NonNullable<GameRecord['dnd']['explorationMap']>): GameRecord {
    return {
        gameId: 'g',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [{ slotIndex: 0, name: 'Aldric', color: '#fbbf24' }],
        dnd: {
            scenarioId: 'test',
            sheets: {
                '0': {
                    id: 's0',
                    ownerSlot: 0,
                    name: 'Aldric',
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

describe('mapPointerHit', () => {
    it('returns location label and occupants when hovering a room', () => {
        const map = createExplorationMap([0], { id: 'hall', label: 'Entry Hall', x: 0, y: 0 })!;
        const game = minimalGame(map);
        const view = buildMapViewForSlot(map, 0, game.dnd.sheets, game.players);
        const region = view.regions.hall!;
        const labels = new Map([['hall', 'Entry Hall']]);
        const occupants = new Map([['hall', ['Aldric']]]);
        const hit = hitTestMapPointer(region.x + 1.2, region.y + 1.2, view, labels, occupants);
        expect(hit?.text).toContain('Entry Hall');
        expect(hit?.text).toContain('Aldric');
    });

    it('returns creature label when hovering a presence marker', () => {
        const map = createExplorationMap([0], { id: 'cave', label: 'Cave', x: 0, y: 0 })!;
        applyMapUpdate(
            map,
            {
                present: [{ entityId: 'kobold', label: 'Kobolds', locationId: 'cave', count: 3 }]
            },
            [0]
        );
        const game = minimalGame(map);
        const view = buildMapViewForSlot(map, 0, game.dnd.sheets, game.players);
        expect(view.creatureMarkers.length).toBe(1);
        const m = view.creatureMarkers[0]!;
        const hit = hitTestMapPointer(m.x, m.y, view, new Map(), new Map());
        expect(hit?.text).toBe('Kobolds ×3');
    });
});
