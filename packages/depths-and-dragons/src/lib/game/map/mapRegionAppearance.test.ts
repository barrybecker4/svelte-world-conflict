import { describe, it, expect } from 'vitest';
import type { GameRecord } from '../types';
import { applyMapUpdate, buildMapViewForSlot, createExplorationMap } from './explorationMap';
import { inferRegionAppearanceFromText, regionAppearanceForDiscover } from './mapRegionAppearance';

function minimalGame(map: ReturnType<typeof createExplorationMap>): GameRecord {
    return {
        gameId: 'g',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 2,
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
                    gold: 0
                } as GameRecord['dnd']['sheets']['0']
            },
            log: { recentEvents: [] },
            explorationMap: map!
        }
    } as GameRecord;
}

describe('mapRegionAppearance', () => {
    it('infers circle from round chamber prose', () => {
        expect(inferRegionAppearanceFromText('A circular chamber of polished stone.')).toBe('circle');
    });

    it('infers cavern from irregular cave prose', () => {
        expect(inferRegionAppearanceFromText('An irregular natural cave winds ahead.')).toBe('cavern');
    });

    it('infers outdoor from field and sunlight', () => {
        expect(inferRegionAppearanceFromText('A sunlit field stretches under open sky.')).toBe('outdoor');
    });

    it('defaults to dungeon when no cues', () => {
        expect(regionAppearanceForDiscover('Upper Hall', 'Stone walls and torches.')).toBe('dungeon');
    });

    it('buildMapViewForSlot includes region appearance for explored locations', () => {
        const map = createExplorationMap([0], { id: 'start', label: 'Start', x: 0, y: 0 })!;
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'meadow',
                        label: 'Meadow',
                        connectFrom: 'start',
                        connectDirection: 'e',
                        appearance: 'outdoor'
                    }
                ]
            },
            [0]
        );
        const game = minimalGame(map);
        const view = buildMapViewForSlot(map, 0, game.dnd.sheets, game.players);
        expect(view.regionAppearance.meadow).toBe('outdoor');
    });
});
