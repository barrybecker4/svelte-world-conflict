import { describe, expect, it } from 'vitest';
import { SeededRandom } from '../random/seededRandom';
import { toyHash } from '../hash/toyHash';
import { forgeableMessages } from './forgeable';
import { generateWotsKeys } from './keys';
import { signWots } from './sign';
import { verifyWots } from './verify';
import { digitsFromDigest } from './digits';

describe('WOTS', () => {
    it('verifies an honest signature', () => {
        const random = new SeededRandom(7);
        const { publicKey, secret } = generateWotsKeys(random, 4);
        const signature = signWots(secret, 'hello');
        expect(verifyWots(publicKey, 'hello', signature)).toBe(true);
        expect(verifyWots(publicKey, 'other', signature)).toBe(false);
    });

    it('allows no digest forgery from a single signature', () => {
        const random = new SeededRandom(11);
        const { secret } = generateWotsKeys(random, 4);
        const signature = signWots(secret, 'one');
        const signedDigest = toyHash(4, 'wots-msg', 'one');
        const forgeable = forgeableMessages([signature], 4);
        expect(forgeable).toEqual([signedDigest]);
    });

    it('averages about 6.7 forgeable digests from two signatures on one key', () => {
        let total = 0;
        const trials = 200;
        for (let seed = 0; seed < trials; seed++) {
            const random = new SeededRandom(seed + 1000);
            const { secret } = generateWotsKeys(random, 4);
            const firstMessage = `m-${seed}-a`;
            const secondMessage = `m-${seed}-b`;
            const first = signWots(secret, firstMessage);
            const second = signWots(secret, secondMessage);
            total += forgeableMessages([first, second], 4).length;
        }
        const average = total / trials;
        expect(average).toBeGreaterThan(5.5);
        expect(average).toBeLessThan(8);
    });

    it('checksum blocks climbing only one message digit', () => {
        const digits = digitsFromDigest(0b0001);
        expect(digits[0]).toBe(1);
        expect(digits[1]).toBe(0);
        expect(digits[2] + digits[3] * 4).toBe(3 - 1 + 3 - 0);
    });
});
