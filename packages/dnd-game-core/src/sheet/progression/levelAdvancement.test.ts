import { describe, expect, it } from 'vitest';
import type { CharacterSheet } from '../../types';
import { levelFromXp, levelUpSheetFromXp, maxHpForLevel } from './levelAdvancement';

function fighterSheet(xp = 0, level = 1): CharacterSheet {
    return {
        id: 'sheet-0',
        ownerSlot: 0,
        name: 'Bar',
        class: 'Fighter',
        race: 'Human',
        gender: 'Male',
        level,
        hp: { current: 12, max: 12 },
        ac: 16,
        abilities: { STR: 14, DEX: 10, CON: 14, INT: 10, WIS: 10, CHA: 10 },
        savingThrows: [],
        skills: [],
        inventory: [],
        spells: [],
        spellSlots: { byLevel: {} },
        languages: ['Common'],
        features: [],
        conditions: [],
        xp,
        gold: 10,
        notes: ''
    };
}

function wizardSheet(xp = 0, level = 1): CharacterSheet {
    return {
        ...fighterSheet(xp, level),
        name: 'Elara',
        class: 'Wizard',
        hp: { current: 8, max: 8 },
        spellSlots: { byLevel: { '1': { max: 2, used: 0 } } }
    };
}

describe('levelAdvancement', () => {
    it('computes max HP by level with CON modifier', () => {
        const abilities = { STR: 10, DEX: 10, CON: 14, INT: 10, WIS: 10, CHA: 10 };
        expect(maxHpForLevel('Fighter', abilities, 1)).toBe(12);
        expect(maxHpForLevel('Fighter', abilities, 2)).toBeGreaterThan(12);
    });

    it('derives level from cumulative XP thresholds', () => {
        expect(levelFromXp(0)).toBe(1);
        expect(levelFromXp(299)).toBe(1);
        expect(levelFromXp(300)).toBe(2);
        expect(levelFromXp(899)).toBe(2);
        expect(levelFromXp(900)).toBe(3);
    });

    it('levels up fighter from 300 XP to level 2 with HP gain', () => {
        const sheet = fighterSheet(300, 1);
        const change = levelUpSheetFromXp(sheet);
        expect(change).not.toBeNull();
        expect(sheet.level).toBe(2);
        expect(sheet.hp.max).toBeGreaterThan(change!.hpBefore.max);
        expect(sheet.hp.current).toBe(sheet.hp.max);
        expect(change!.fromLevel).toBe(1);
        expect(change!.toLevel).toBe(2);
    });

    it('updates spell slots for wizard on level 2', () => {
        const sheet = wizardSheet(300, 1);
        const change = levelUpSheetFromXp(sheet);
        expect(change).not.toBeNull();
        expect(sheet.spellSlots.byLevel['1']?.max).toBe(3);
    });
});
