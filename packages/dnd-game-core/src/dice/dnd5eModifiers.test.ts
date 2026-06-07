import { describe, expect, it } from 'vitest';
import type { CharacterSheet } from '../types';
import {
    abilityModifier,
    attackBonus,
    proficiencyBonus,
    primaryAttackAbility,
    savingThrowBonus,
    skillCheckBonus
} from './dnd5eModifiers';

function stubSheet(overrides: Partial<CharacterSheet> = {}): CharacterSheet {
    return {
        id: 'sheet-0',
        ownerSlot: 0,
        name: 'Test',
        class: 'Fighter',
        race: 'Human',
        gender: 'Male',
        level: 1,
        hp: { current: 10, max: 10 },
        ac: 16,
        abilities: { STR: 16, DEX: 10, CON: 14, INT: 8, WIS: 12, CHA: 10 },
        savingThrows: [],
        skills: [],
        inventory: [],
        spells: [],
        spellSlots: { byLevel: {} },
        languages: ['Common'],
        features: [],
        conditions: [],
        xp: 0,
        gold: 10,
        notes: '',
        ...overrides
    };
}

describe('abilityModifier', () => {
    it('uses 5e formula', () => {
        expect(abilityModifier(16)).toBe(3);
        expect(abilityModifier(10)).toBe(0);
    });
});

describe('proficiencyBonus', () => {
    it('returns +2 at level 1', () => {
        expect(proficiencyBonus(1)).toBe(2);
        expect(proficiencyBonus(4)).toBe(2);
        expect(proficiencyBonus(5)).toBe(3);
    });
});

describe('attackBonus', () => {
    it('uses STR for L1 fighter', () => {
        const sheet = stubSheet({ class: 'Fighter' });
        expect(primaryAttackAbility('Fighter')).toBe('STR');
        expect(attackBonus(sheet)).toBe(3 + 2);
    });

    it('uses DEX for L1 rogue', () => {
        const sheet = stubSheet({
            class: 'Rogue',
            abilities: { STR: 8, DEX: 16, CON: 12, INT: 14, WIS: 10, CHA: 10 }
        });
        expect(attackBonus(sheet)).toBe(3 + 2);
    });
});

describe('savingThrowBonus', () => {
    it('adds proficiency for class saves when sheet list empty', () => {
        const sheet = stubSheet({ class: 'Fighter' });
        expect(savingThrowBonus(sheet, 'STR')).toBe(3 + 2);
        expect(savingThrowBonus(sheet, 'INT')).toBe(-1);
    });
});

describe('skillCheckBonus', () => {
    it('adds proficiency when sheet lists the skill by name', () => {
        const sheet = stubSheet({
            class: 'Wizard',
            level: 3,
            abilities: { STR: 8, DEX: 10, CON: 12, INT: 16, WIS: 14, CHA: 10 },
            skills: ['History']
        });
        expect(skillCheckBonus(sheet, 'History')).toBe(3 + 2);
        expect(skillCheckBonus(sheet, 'Religion')).toBe(3);
    });
});
