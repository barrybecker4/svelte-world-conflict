import { describe, expect, it } from 'vitest';
import {
    applyAdnd1eAbilityModifiers,
    applyGenderModifiers,
    applyRaceModifiers,
    RACE_ABILITY_DELTAS
} from './adnd1eAbilityModifiers';
import { CHARACTER_RACES } from '../character/characterOptions';
import type { Abilities } from '../types';

const base: Abilities = { STR: 16, DEX: 14, CON: 13, INT: 12, WIS: 10, CHA: 8 };

describe('RACE_ABILITY_DELTAS', () => {
    it('covers every playable race', () => {
        for (const race of CHARACTER_RACES) {
            expect(RACE_ABILITY_DELTAS[race]).toBeDefined();
        }
    });
});

describe('applyRaceModifiers', () => {
    it('leaves human unchanged', () => {
        expect(applyRaceModifiers(base, 'Human')).toEqual(base);
    });

    it('applies dwarf adjustments', () => {
        expect(applyRaceModifiers(base, 'Dwarf')).toEqual({
            ...base,
            CON: 14,
            CHA: 7
        });
    });

    it('applies elf adjustments', () => {
        expect(applyRaceModifiers(base, 'Elf')).toEqual({
            ...base,
            DEX: 15,
            CON: 12
        });
    });

    it('applies gnome adjustments', () => {
        expect(applyRaceModifiers(base, 'Gnome')).toEqual({
            ...base,
            INT: 13,
            WIS: 9
        });
    });

    it('leaves half-elf and tiefling unchanged', () => {
        expect(applyRaceModifiers(base, 'Half-Elf')).toEqual(base);
        expect(applyRaceModifiers(base, 'Tiefling')).toEqual(base);
    });

    it('applies halfling adjustments', () => {
        expect(applyRaceModifiers(base, 'Halfling')).toEqual({
            ...base,
            DEX: 15,
            STR: 15
        });
    });

    it('applies half-orc and dragonborn adjustments', () => {
        const halfOrc = applyRaceModifiers(base, 'Half-Orc');
        expect(halfOrc).toEqual({ ...base, STR: 17, CON: 14, CHA: 6 });
        expect(applyRaceModifiers(base, 'Dragonborn')).toEqual(halfOrc);
    });

    it('normalizes race casing', () => {
        expect(applyRaceModifiers(base, 'half-elf')).toEqual(base);
    });

    it('ignores unknown race', () => {
        expect(applyRaceModifiers(base, 'Vulcan')).toEqual(base);
    });
});

describe('applyGenderModifiers', () => {
    it('leaves male abilities unchanged', () => {
        expect(applyGenderModifiers(base, 'Male').abilities).toEqual(base);
    });

    it('applies -1 STR and random +1 to DEX or CON for females', () => {
        const dexBonus = applyGenderModifiers(base, 'Female', () => 0);
        expect(dexBonus.abilities.STR).toBe(15);
        expect(dexBonus.abilities.DEX).toBe(15);
        expect(dexBonus.abilities.CON).toBe(13);
        expect(dexBonus.genderBonusStat).toBe('DEX');

        const conBonus = applyGenderModifiers(base, 'Female', () => 0.9);
        expect(conBonus.abilities.STR).toBe(15);
        expect(conBonus.abilities.DEX).toBe(14);
        expect(conBonus.abilities.CON).toBe(14);
        expect(conBonus.genderBonusStat).toBe('CON');
    });
});

describe('applyAdnd1eAbilityModifiers', () => {
    it('applies race then gender', () => {
        const result = applyAdnd1eAbilityModifiers(base, 'Halfling', 'Female', () => 0.9);
        expect(result.abilities).toEqual({
            STR: 14,
            DEX: 15,
            CON: 14,
            INT: 12,
            WIS: 10,
            CHA: 8
        });
        expect(result.genderBonusStat).toBe('CON');
    });

    it('stacks elf racial with female dex bonus', () => {
        const result = applyAdnd1eAbilityModifiers(base, 'Elf', 'Female', () => 0);
        expect(result.abilities.STR).toBe(15);
        expect(result.abilities.DEX).toBe(16);
        expect(result.abilities.CON).toBe(12);
        expect(result.genderBonusStat).toBe('DEX');
    });
});
