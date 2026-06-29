import { describe, expect, it } from 'vitest';
import { findDuplicateWords, scoreRound, wordPoints } from './scoring';
import { setDictionaryForTests } from './dictionary';

const grid = [
    ['C', 'A', 'T', 'S'],
    ['A', 'R', 'E', 'D'],
    ['T', 'O', 'P', 'S'],
    ['L', 'I', 'N', 'E']
];

describe('scoring', () => {
    it('scores by word length', () => {
        expect(wordPoints(3)).toBe(1);
        expect(wordPoints(4)).toBe(1);
        expect(wordPoints(5)).toBe(2);
        expect(wordPoints(6)).toBe(3);
        expect(wordPoints(7)).toBe(5);
        expect(wordPoints(8)).toBe(11);
    });

    it('zeros duplicate words across players', () => {
        const dupes = findDuplicateWords({
            '0': ['CAT', 'DOG'],
            '1': ['CAT', 'RAT']
        });
        expect(dupes.has('CAT')).toBe(true);
        expect(dupes.has('DOG')).toBe(false);
    });

    it('scores round with duplicate rule', () => {
        setDictionaryForTests(['CAT', 'RAT', 'LINE']);
        const breakdown = scoreRound(
            grid,
            {
                '0': ['CAT', 'LINE'],
                '1': ['CAT', 'RAT']
            },
            [0, 1]
        );
        expect(breakdown.bySlot['0']!.roundPoints).toBe(1);
        expect(breakdown.bySlot['1']!.roundPoints).toBe(1);
        expect(breakdown.duplicateWords).toContain('CAT');
    });
});
