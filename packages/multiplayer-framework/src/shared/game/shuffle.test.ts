import { describe, expect, it } from 'vitest';
import { mulberry32 } from './mulberry32';
import { shuffleCopy, shuffleInPlace } from './shuffle';

describe('shuffle', () => {
    it('shuffleInPlace is a permutation and deterministic', () => {
        const a = [0, 1, 2, 3, 4, 5];
        const b = [0, 1, 2, 3, 4, 5];
        shuffleInPlace(a, mulberry32(7));
        shuffleInPlace(b, mulberry32(7));
        expect(a).toEqual(b);
        expect([...a].sort((x, y) => x - y)).toEqual([0, 1, 2, 3, 4, 5]);
    });

    it('shuffleCopy does not mutate the input', () => {
        const input = ['a', 'b', 'c', 'd'];
        const copy = shuffleCopy(input, mulberry32(3));
        expect(input).toEqual(['a', 'b', 'c', 'd']);
        expect([...copy].sort()).toEqual(['a', 'b', 'c', 'd']);
    });
});
