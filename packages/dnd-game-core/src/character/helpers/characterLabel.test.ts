import { describe, expect, it } from 'vitest';
import type { CharacterSheet } from '../types';
import { characterLabelForSlot } from './characterLabel';

function sheet(overrides: Partial<CharacterSheet> = {}): CharacterSheet {
    return {
        id: 's0',
        ownerSlot: 0,
        name: 'Briana',
        class: 'Fighter',
        race: 'Human',
        gender: 'Female',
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
        gold: 0,
        notes: '',
        ...overrides
    };
}

describe('characterLabelForSlot (sheet display)', () => {
    it('formats name, race, class, and slot', () => {
        expect(characterLabelForSlot({ '0': sheet() }, 0)).toBe(
            'Briana (Human Fighter, slot 0)'
        );
    });

    it('falls back when sheet is missing', () => {
        expect(characterLabelForSlot({}, 2)).toBe('Player 2');
    });
});
