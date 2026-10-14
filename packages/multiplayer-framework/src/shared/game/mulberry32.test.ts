import { describe, expect, it } from 'vitest';
import { advanceMulberry32, createSeededRng, hashString, mulberry32 } from './mulberry32';

describe('mulberry32', () => {
    it('is deterministic for the same seed', () => {
        const a = mulberry32(42);
        const b = mulberry32(42);
        const seqA = [a(), a(), a(), a(), a()];
        const seqB = [b(), b(), b(), b(), b()];
        expect(seqA).toEqual(seqB);
        expect(seqA.every(v => v >= 0 && v < 1)).toBe(true);
    });

    it('differs for different seeds', () => {
        expect(mulberry32(1)()).not.toBe(mulberry32(2)());
    });
});

describe('advanceMulberry32', () => {
    it('matches successive mulberry32 values when stepped from the same seed', () => {
        const rng = mulberry32(99);
        let state = 99;
        for (let i = 0; i < 8; i++) {
            const expected = rng();
            const stepped = advanceMulberry32(state);
            state = stepped.state;
            expect(stepped.value).toBe(expected);
        }
    });
});

describe('hashString / createSeededRng', () => {
    it('hashes stably', () => {
        expect(hashString('abc')).toBe(hashString('abc'));
        expect(hashString('abc')).not.toBe(hashString('abd'));
    });

    it('createSeededRng is deterministic', () => {
        const a = createSeededRng('campaign:1');
        const b = createSeededRng('campaign:1');
        expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    });
});
