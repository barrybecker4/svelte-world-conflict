import { describe, expect, it, beforeEach } from 'vitest';
import { canFormWordOnGrid, validateWordSubmission } from './pathValidation';
import { setDictionaryForTests } from './dictionary';

const grid = [
    ['C', 'A', 'T', 'S'],
    ['A', 'R', 'E', 'D'],
    ['T', 'O', 'P', 'S'],
    ['Qu', 'I', 'Z', 'X']
];

describe('pathValidation', () => {
    beforeEach(() => {
        setDictionaryForTests(['CAT', 'CAR', 'TOP', 'QUIT', 'QUIZ', 'RAT', 'STAR', 'CATS']);
    });

    it('finds simple words', () => {
        expect(canFormWordOnGrid(grid, 'cat')).toBe(true);
        expect(canFormWordOnGrid(grid, 'rat')).toBe(true);
        expect(canFormWordOnGrid(grid, 'star')).toBe(true);
    });

    it('handles Qu tile', () => {
        expect(canFormWordOnGrid(grid, 'quit')).toBe(true);
        expect(canFormWordOnGrid(grid, 'quiz')).toBe(true);
    });

    it('rejects reuse of same cube in one word', () => {
        expect(canFormWordOnGrid(grid, 'aaa')).toBe(false);
    });

    it('rejects words not on board', () => {
        expect(canFormWordOnGrid(grid, 'dog')).toBe(false);
    });

    it('validates dictionary and board together', () => {
        expect(validateWordSubmission(grid, 'cat')).toEqual({ ok: true, word: 'CAT' });
        expect(validateWordSubmission(grid, 'dog').ok).toBe(false);
        expect(validateWordSubmission(grid, 'xy').ok).toBe(false);
    });
});
