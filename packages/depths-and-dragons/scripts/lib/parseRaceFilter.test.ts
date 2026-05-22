import { describe, expect, it } from 'vitest';
import { extractRaceArg, parseRaceFilter } from './parseRaceFilter';

describe('extractRaceArg', () => {
    it('extracts value from --race=<value>', () => {
        expect(extractRaceArg(['node', 'script.ts', '--race=Human'])).toBe('Human');
    });

    it('extracts value from --race <value>', () => {
        expect(extractRaceArg(['node', 'script.ts', '--race', 'Elf'])).toBe('Elf');
    });

    it('extracts value from -r <value>', () => {
        expect(extractRaceArg(['node', 'script.ts', '-r', 'Dwarf'])).toBe('Dwarf');
    });

    it('returns undefined when no flag is present', () => {
        expect(extractRaceArg(['node', 'script.ts'])).toBeUndefined();
    });

    it('returns empty string for --race= with no value (caller decides)', () => {
        expect(extractRaceArg(['node', 'script.ts', '--race='])).toBe('');
    });

    it('returns undefined when --race is the last argument', () => {
        expect(extractRaceArg(['node', 'script.ts', '--race'])).toBeUndefined();
    });

    it('returns undefined when -r is the last argument', () => {
        expect(extractRaceArg(['node', 'script.ts', '-r'])).toBeUndefined();
    });

    it('prefers --race=<value> over a later positional --race', () => {
        expect(
            extractRaceArg(['node', 'script.ts', '--race=Human', '--race', 'Elf'])
        ).toBe('Human');
    });
});

describe('parseRaceFilter', () => {
    it('returns no race and not-requested when flag absent', () => {
        expect(parseRaceFilter(['node', 'script.ts'])).toEqual({
            race: undefined,
            requested: false
        });
    });

    it('normalizes case-insensitive race values', () => {
        expect(parseRaceFilter(['node', 'script.ts', '--race=human']).race).toBe('Human');
        expect(parseRaceFilter(['node', 'script.ts', '-r', 'HALF-elf']).race).toBe('Half-Elf');
    });

    it('marks requested=true with an invalid race value', () => {
        expect(parseRaceFilter(['node', 'script.ts', '--race=Klingon'])).toEqual({
            race: undefined,
            requested: true
        });
    });

    it('marks requested=true when --race has no value', () => {
        const result = parseRaceFilter(['node', 'script.ts', '--race']);
        expect(result.race).toBeUndefined();
        expect(result.requested).toBe(true);
    });

    it('marks requested=true when --race= is empty', () => {
        const result = parseRaceFilter(['node', 'script.ts', '--race=']);
        expect(result.race).toBeUndefined();
        expect(result.requested).toBe(true);
    });

    it('marks requested=true when -r has no value', () => {
        const result = parseRaceFilter(['node', 'script.ts', '-r']);
        expect(result.race).toBeUndefined();
        expect(result.requested).toBe(true);
    });
});
