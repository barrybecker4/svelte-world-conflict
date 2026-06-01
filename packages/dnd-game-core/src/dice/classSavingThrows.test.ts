import { describe, expect, it } from 'vitest';
import { CLASS_SAVING_THROWS, classSavingThrows } from './classSavingThrows';

describe('classSavingThrows', () => {
    it('exposes all standard classes', () => {
        expect(Object.keys(CLASS_SAVING_THROWS)).toHaveLength(12);
    });

    it('returns proficiencies for known class (case-insensitive)', () => {
        expect(classSavingThrows('Fighter')).toEqual(['STR', 'CON']);
        expect(classSavingThrows('  wizard ')).toEqual(['INT', 'WIS']);
    });

    it('returns empty array for unknown class', () => {
        expect(classSavingThrows('Artificer')).toEqual([]);
        expect(classSavingThrows('')).toEqual([]);
    });
});
