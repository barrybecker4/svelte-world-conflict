import { describe, expect, it } from 'vitest';
import { createExplorationMap } from './explorationMap';
import type { CharacterSheet } from '../types';
import { anchorLocationForWitnesses, inferMovingWitnessSlots } from './mapWitnesses';

describe('mapWitnesses', () => {
    it('anchorLocationForWitnesses picks the room with the most witnesses', () => {
        const map = createExplorationMap([0, 1], { id: 'a', label: 'A', x: 0, y: 0 })!;
        map.positions['0'] = 'a';
        map.positions['1'] = 'a';
        expect(anchorLocationForWitnesses(map, [0, 1])).toBe('a');
    });

    it('inferMovingWitnessSlots keeps only movers in split-party text', () => {
        const sheets: Record<string, CharacterSheet> = {
            '0': {
                id: 's0',
                ownerSlot: 0,
                name: 'Barry',
                class: 'Fighter',
                race: 'Human',
                gender: 'Male',
                level: 1,
                hp: { current: 10, max: 10 },
                ac: 14,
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
                gold: 0,
                notes: ''
            },
            '1': {
                id: 's1',
                ownerSlot: 1,
                name: 'Withers',
                class: 'Wizard',
                race: 'Human',
                gender: 'Male',
                level: 1,
                hp: { current: 8, max: 8 },
                ac: 12,
                abilities: { STR: 8, DEX: 10, CON: 10, INT: 14, WIS: 10, CHA: 10 },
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
        };
        const moving = inferMovingWitnessSlots(
            'Barry heads east while Withers studies the tome.',
            [0, 1],
            sheets
        );
        expect(moving).toEqual([0]);
    });
});
