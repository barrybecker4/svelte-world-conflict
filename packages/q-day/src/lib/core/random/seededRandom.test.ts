import { describe, expect, it } from 'vitest';
import { SeededRandom } from './seededRandom';

describe('SeededRandom', () => {
    it('replays the same sequence for the same seed', () => {
        const first = new SeededRandom(42);
        const second = new SeededRandom(42);
        const firstValues = [first.next(), first.nextInt(10), first.pick(['a', 'b', 'c'])];
        const secondValues = [second.next(), second.nextInt(10), second.pick(['a', 'b', 'c'])];
        expect(firstValues).toEqual(secondValues);
    });

    it('diverges for different seeds', () => {
        const left = new SeededRandom(1);
        const right = new SeededRandom(2);
        expect(left.next()).not.toBe(right.next());
    });
});
