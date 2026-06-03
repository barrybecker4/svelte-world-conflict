import { describe, it, expect } from 'vitest';
import {
    allCharacterPortraitCombos,
    allCharacterPortraitSlugs,
    characterPortraitSlug,
    characterPortraitUrls,
    characterPortraitUrlsFromSheet
} from './characterPortraits';
import { CHARACTER_GENDERS } from '../characterOptions';
import { countAllowedRaceClassCombos } from '../raceClassRestrictions';

describe('characterPortraitSlug', () => {
    it('builds stable slugs for canonical values', () => {
        expect(characterPortraitSlug('Human', 'Fighter', 'Male')).toBe('human-fighter-male');
        expect(characterPortraitSlug('Half-Elf', 'Wizard', 'Female')).toBe('half-elf-wizard-female');
        expect(characterPortraitSlug('Tiefling', 'Warlock', 'Female')).toBe('tiefling-warlock-female');
    });

    it('normalizes case and spacing', () => {
        expect(characterPortraitSlug('half-elf', 'wizard', 'female')).toBe('half-elf-wizard-female');
        expect(characterPortraitSlug('  ELF  ', '  ROGUE  ', '  Male  ')).toBe('elf-rogue-male');
    });

    it('returns undefined for invalid values', () => {
        expect(characterPortraitSlug('Orc', 'Fighter', 'Male')).toBeUndefined();
        expect(characterPortraitSlug('Human', 'Necromancer', 'Male')).toBeUndefined();
        expect(characterPortraitSlug('Human', 'Fighter', 'Other')).toBeUndefined();
    });

    it('returns undefined for disallowed AD&D race/class pairs', () => {
        expect(characterPortraitSlug('Halfling', 'Wizard', 'Male')).toBeUndefined();
        expect(characterPortraitSlug('Elf', 'Cleric', 'Female')).toBeUndefined();
    });
});

describe('characterPortraitUrls', () => {
    it('maps slug to static asset paths', () => {
        expect(characterPortraitUrls('human-fighter-male')).toEqual({
            face: '/characters/human-fighter-male/face.webp',
            full: '/characters/human-fighter-male/full.webp'
        });
    });
});

describe('characterPortraitUrlsFromSheet', () => {
    it('resolves from sheet fields', () => {
        expect(characterPortraitUrlsFromSheet('Elf', 'Wizard', 'Male')).toEqual({
            face: '/characters/elf-wizard-male/face.webp',
            full: '/characters/elf-wizard-male/full.webp'
        });
    });
});

describe('allCharacterPortraitSlugs', () => {
    it('produces unique slugs for allowed AD&D race/class/gender combos', () => {
        const expected = countAllowedRaceClassCombos() * CHARACTER_GENDERS.length;
        const slugs = allCharacterPortraitSlugs();
        expect(slugs).toHaveLength(expected);
        expect(new Set(slugs).size).toBe(slugs.length);
    });

    it('includes allowed halfling combos only', () => {
        const combos = allCharacterPortraitCombos();
        const halfling = combos.filter((c) => c.race === 'Halfling');
        expect(halfling).toHaveLength(4);
        expect(halfling.every((c) => c.charClass === 'Fighter' || c.charClass === 'Rogue')).toBe(true);
    });
});
