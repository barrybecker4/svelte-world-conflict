import { describe, it, expect } from 'vitest';
import { validatePlayerSetup } from './validatePlayerSetup';

describe('validatePlayerSetup', () => {
    it('accepts a valid setup', () => {
        const result = validatePlayerSetup({
            characterName: 'Aldric',
            race: 'elf',
            charClass: 'wizard',
            gender: 'female'
        });
        expect(result.valid).toBe(true);
        expect(result.setup).toEqual({
            characterName: 'Aldric',
            race: 'Elf',
            charClass: 'Wizard',
            gender: 'Female'
        });
    });

    it('rejects missing character name', () => {
        const result = validatePlayerSetup({
            characterName: '  ',
            race: 'Human',
            charClass: 'Fighter',
            gender: 'Male'
        });
        expect(result.valid).toBe(false);
    });

    it('rejects missing gender', () => {
        const result = validatePlayerSetup({
            characterName: 'Aldric',
            race: 'Human',
            charClass: 'Fighter'
        });
        expect(result.valid).toBe(false);
    });

    it('rejects invalid race', () => {
        const result = validatePlayerSetup({
            characterName: 'Aldric',
            race: 'Vulcan',
            charClass: 'Fighter',
            gender: 'Male'
        });
        expect(result.valid).toBe(false);
    });

    it('rejects disallowed race/class combination', () => {
        const result = validatePlayerSetup({
            characterName: 'Pippin',
            race: 'Halfling',
            charClass: 'Wizard',
            gender: 'Male'
        });
        expect(result.valid).toBe(false);
        expect(result.error).toContain('Halfling');
    });

    it('rejects character names longer than 40 characters', () => {
        const result = validatePlayerSetup({
            characterName: 'a'.repeat(41),
            race: 'Human',
            charClass: 'Fighter',
            gender: 'Male'
        });
        expect(result.valid).toBe(false);
        expect(result.error).toContain('40');
    });
});
