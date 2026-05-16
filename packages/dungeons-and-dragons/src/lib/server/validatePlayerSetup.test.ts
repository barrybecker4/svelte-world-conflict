import { describe, it, expect } from 'vitest';
import { validatePlayerSetup } from './validatePlayerSetup';

describe('validatePlayerSetup', () => {
    it('accepts a valid setup', () => {
        const result = validatePlayerSetup({
            characterName: 'Aldric',
            race: 'elf',
            charClass: 'wizard'
        });
        expect(result.valid).toBe(true);
        expect(result.setup).toEqual({
            characterName: 'Aldric',
            race: 'Elf',
            charClass: 'Wizard'
        });
    });

    it('rejects missing character name', () => {
        const result = validatePlayerSetup({
            characterName: '  ',
            race: 'Human',
            charClass: 'Fighter'
        });
        expect(result.valid).toBe(false);
    });

    it('rejects invalid race', () => {
        const result = validatePlayerSetup({
            characterName: 'Aldric',
            race: 'Vulcan',
            charClass: 'Fighter'
        });
        expect(result.valid).toBe(false);
    });
});
