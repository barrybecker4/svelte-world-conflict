import { describe, expect, it } from 'vitest';
import { RACE_ABILITY_DELTAS } from '../../ability/adnd1eAbilityModifiers';
import {
    CHARACTER_CLASSES,
    CHARACTER_GENDERS,
    CHARACTER_RACES
} from '../characterOptions';
import {
    classCreationTooltip,
    formatAbilityAdjustments,
    genderCreationTooltip,
    raceCreationTooltip
} from './creationTooltips';

describe('formatAbilityAdjustments', () => {
    it('formats positive and negative deltas with unicode minus', () => {
        expect(formatAbilityAdjustments({ CON: 1, CHA: -1 })).toBe('CON +1, CHA −1');
    });

    it('returns None for empty deltas', () => {
        expect(formatAbilityAdjustments({})).toBe('None');
    });

    it('orders abilities STR through CHA', () => {
        expect(formatAbilityAdjustments({ CHA: -2, STR: 1, CON: 1 })).toBe('STR +1, CON +1, CHA −2');
    });
});

describe('raceCreationTooltip', () => {
    it('returns a non-empty tooltip for every race', () => {
        for (const race of CHARACTER_RACES) {
            const text = raceCreationTooltip(race);
            expect(text.length).toBeGreaterThan(0);
            expect(text).toContain('Ability adjustments:');
        }
    });

    it('includes Dwarf ability deltas from RACE_ABILITY_DELTAS', () => {
        const text = raceCreationTooltip('Dwarf');
        expect(text).toContain(formatAbilityAdjustments(RACE_ABILITY_DELTAS.Dwarf));
        expect(text).toContain('CON +1, CHA −1');
        expect(text).toContain('Darkvision');
        expect(text).toContain('Dwarven Resilience');
        expect(text).toContain('Allowed classes:');
    });

    it('shows no ability adjustments for Human', () => {
        const text = raceCreationTooltip('Human');
        expect(text).toContain('Ability adjustments: None');
        expect(text).toContain('Allowed classes: Any');
    });
});

describe('classCreationTooltip', () => {
    it('returns a non-empty tooltip for every class', () => {
        for (const charClass of CHARACTER_CLASSES) {
            const text = classCreationTooltip(charClass);
            expect(text.length).toBeGreaterThan(0);
            expect(text).toContain('Ability roll priority:');
        }
    });

    it('includes Paladin roll priority and starting features', () => {
        const text = classCreationTooltip('Paladin');
        expect(text).toContain('Ability roll priority: STR, CHA, CON, WIS, DEX, INT');
        expect(text).toContain('Divine Sense');
        expect(text).toContain('Lay on Hands');
    });
});

describe('genderCreationTooltip', () => {
    it('returns a non-empty tooltip for every gender', () => {
        for (const gender of CHARACTER_GENDERS) {
            const text = genderCreationTooltip(gender);
            expect(text.length).toBeGreaterThan(0);
            expect(text).toContain('Ability adjustments:');
        }
    });

    it('describes Female ability adjustments', () => {
        const text = genderCreationTooltip('Female');
        expect(text).toContain('she/her');
        expect(text).toContain('STR −1; +1 DEX or CON (random at creation)');
    });

    it('describes Male with no adjustments', () => {
        const text = genderCreationTooltip('Male');
        expect(text).toContain('he/him');
        expect(text).toContain('Ability adjustments: None');
    });
});
