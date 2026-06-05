import { describe, it, expect } from 'vitest';
import type { GameRecord } from '../../types';
import { applyMapUpdate, buildMapViewForSlot, createExplorationMap } from '../explorationMap';
import {
    inferIndoorFromScene,
    inferRegionAppearanceFromText,
    regionAppearanceForDiscover
} from './mapRegionAppearance';

function minimalGame(map: ReturnType<typeof createExplorationMap>): GameRecord {
    return {
        gameId: 'g',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [{ slotIndex: 0, name: 'A', color: '#f00' }],
        createdAt: Date.now(),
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
                    notes: '',
                    gold: 0
                }
            },
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: [],
            explorationMap: map!
        }
    };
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

    it('infers outdoor from scorched hills prose', () => {
        const text =
            'The hills here are cracked and bare, the grass burned away long ago. Ash drifts on a wind that smells of charcoal.';
        expect(inferRegionAppearanceFromText(text)).toBe('outdoor');
    });

    it('seeds starting location appearance from opening narration', () => {
        const opening =
            'The hills here are cracked and bare, the grass burned away long ago. Heat shimmers above a sunken stair sealed by stone doors etched with soot-black runes.';
        const map = createExplorationMap(
            [0],
            { id: 'barrow-approach', label: 'Barrow Approach', x: 0, y: 0 },
            opening
        )!;
        expect(map.regionAppearance?.['barrow-approach']).toBe('outdoor');
        expect(map.regions?.['barrow-approach']?.w).toBe(11);
        expect(map.regions?.['barrow-approach']?.h).toBe(9);
    });

    it('infers outdoor for Barrow Approach label when appearance is not stored', () => {
        const map = createExplorationMap([0], {
            id: 'barrow-approach',
            label: 'Barrow Approach',
            x: 0,
            y: 0
        })!;
        delete map.regionAppearance;
        const game = minimalGame(map);
        const view = buildMapViewForSlot(map, 0, game.dnd.sheets, game.players);
        expect(view.regionAppearance['barrow-approach']).toBe('outdoor');
    });

    it('infers outdoor from thicket and brambles prose', () => {
        const text =
            'To their east, the ravine gives way to a dense thicket of brambles and thick undergrowth. The air is heavy with damp earth.';
        expect(inferRegionAppearanceFromText(text)).toBe('outdoor');
    });

    it('detects citadel corridor prose as indoor even with ravine label', () => {
        const narrative =
            'You find yourselves standing at the base of the stair, facing a large stone door. Beyond the doorway lies a narrow corridor, approximately 10 feet wide, with a low ceiling of about 7 feet.';
        expect(inferIndoorFromScene(narrative)).toBe(true);
        expect(regionAppearanceForDiscover('Bottom Of The Ravine', narrative)).toBe('dungeon');
    });

    it('detects descend to bottom as indoor transition context', () => {
        expect(inferIndoorFromScene('Barry\ndescend to bottom')).toBe(true);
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
                ],
                move: [{ slot: '0', locationId: 'meadow' }]
            },
            [0]
        );
        const game = minimalGame(map);
        const view = buildMapViewForSlot(map, 0, game.dnd.sheets, game.players);
        expect(view.regionAppearance.meadow).toBe('outdoor');
    });
});
