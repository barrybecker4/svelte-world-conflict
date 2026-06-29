import { describe, expect, it, beforeEach } from 'vitest';
import { findAllWordsOnGrid } from './puzzleSolver';
import { setDictionaryForTests } from './dictionary';

const grid = [
    ['C', 'A', 'T', 'S'],
    ['A', 'R', 'E', 'D'],
    ['T', 'O', 'P', 'S'],
    ['Qu', 'I', 'Z', 'X']
];

describe('puzzleSolver', () => {
    beforeEach(() => {
        setDictionaryForTests(['CAT', 'CAR', 'TOP', 'QUIT', 'QUIZ', 'RAT', 'STAR', 'CATS', 'DOG', 'AAA']);
    });

    it('finds all valid words on the grid', () => {
        const words = findAllWordsOnGrid(grid).map(w => w.word);
        expect(words).toContain('CAT');
        expect(words).toContain('CAR');
        expect(words).toContain('RAT');
        expect(words).toContain('STAR');
        expect(words).toContain('QUIT');
        expect(words).toContain('QUIZ');
        expect(words).toContain('TOP');
    });

    it('excludes words not on board or not in dictionary', () => {
        const words = findAllWordsOnGrid(grid).map(w => w.word);
        expect(words).not.toContain('DOG');
        expect(words).not.toContain('AAA');
    });

    it('handles Qu tile in found words', () => {
        const words = findAllWordsOnGrid(grid).map(w => w.word);
        expect(words).toContain('QUIT');
        expect(words).toContain('QUIZ');
    });

    it('sorts by length descending then alphabetically', () => {
        const results = findAllWordsOnGrid(grid);
        for (let i = 1; i < results.length; i++) {
            const prev = results[i - 1]!;
            const cur = results[i]!;
            if (prev.length === cur.length) {
                expect(prev.word.localeCompare(cur.word)).toBeLessThanOrEqual(0);
            } else {
                expect(prev.length).toBeGreaterThanOrEqual(cur.length);
            }
        }
    });

    it('includes point values', () => {
        const cat = findAllWordsOnGrid(grid).find(w => w.word === 'CAT');
        expect(cat).toEqual({ word: 'CAT', length: 3, points: 1 });
    });
});
