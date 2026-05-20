import { describe, it, expect } from 'vitest';
import { CHARACTER_GENDERS } from './characterOptions';
import {
    allowedClassesForRace,
    countAllowedRaceClassCombos,
    isRaceClassAllowed
} from './raceClassRestrictions';

describe('raceClassRestrictions', () => {
    it('allows all classes for humans', () => {
        expect(allowedClassesForRace('Human')).toHaveLength(12);
    });

    it('restricts halfling to fighter and thief analogs', () => {
        expect(allowedClassesForRace('Halfling')).toEqual(['Fighter', 'Rogue']);
        expect(isRaceClassAllowed('Halfling', 'Wizard')).toBe(false);
    });

    it('restricts elf from cleric and paladin', () => {
        expect(isRaceClassAllowed('Elf', 'Wizard')).toBe(true);
        expect(isRaceClassAllowed('Elf', 'Cleric')).toBe(false);
        expect(isRaceClassAllowed('Elf', 'Paladin')).toBe(false);
    });

    it('restricts dwarf from arcane casters', () => {
        expect(isRaceClassAllowed('Dwarf', 'Fighter')).toBe(true);
        expect(isRaceClassAllowed('Dwarf', 'Wizard')).toBe(false);
    });

    it('counts fewer than unconstrained 9×12 pairs', () => {
        const allowed = countAllowedRaceClassCombos();
        expect(allowed).toBeLessThan(9 * 12);
        expect(allowed * CHARACTER_GENDERS.length).toBe(100);
    });
});
