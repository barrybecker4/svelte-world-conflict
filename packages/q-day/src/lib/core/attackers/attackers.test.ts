import { describe, expect, it } from 'vitest';
import { SeededRandom } from '../random/seededRandom';
import { DEFAULT_TOY_DIAL } from '../types';
import {
    createBruteForceAttacker,
    createGroverAttacker,
    createGuesserAttacker,
    createLatticeReductionAttacker,
    createReuseAttacker,
    createShorAttacker
} from './index';
import { generateWotsKeys, signWots } from '../wots';
import { schnorrScheme } from '../schemes/schnorr';

describe('attackers', () => {
    it('brute-force finds a 4-bit target', () => {
        const attacker = createBruteForceAttacker({
            hashBits: 4,
            target: 7,
            predicate: candidate => candidate === 7
        });
        let forged = false;
        for (let step = 0; step < 20; step++) {
            const result = attacker.step();
            if (result.forged) forged = true;
            if (result.done) break;
        }
        expect(forged).toBe(true);
        expect(attacker.estimatedCost(DEFAULT_TOY_DIAL)).toBe(16);
    });

    it('Shor, Grover, reuse, lattice, guesser expose step and cost', () => {
        const keys = schnorrScheme.generateKeys(new SeededRandom(2));
        expect(createShorAttacker(keys.publicKey.point).step().done).toBe(true);
        expect(createGroverAttacker(4).estimatedCost(DEFAULT_TOY_DIAL)).toBe(4);

        const wots = generateWotsKeys(new SeededRandom(3), 4);
        const first = signWots(wots.secret, 'a');
        const second = signWots(wots.secret, 'b');
        expect(createReuseAttacker([first, second]).step().forged).toBe(true);

        expect(createLatticeReductionAttacker(2).step().forged).toBe(true);
        expect(
            createLatticeReductionAttacker(10).estimatedCost({
                ...DEFAULT_TOY_DIAL,
                lattice: { ...DEFAULT_TOY_DIAL.lattice, dimension: 10 }
            })
        ).toBeGreaterThan(100);

        const guesser = createGuesserAttacker(1, new SeededRandom(1), guess => guess === 1);
        let found = false;
        for (let index = 0; index < 8; index++) {
            if (guesser.step().forged) found = true;
        }
        expect(found).toBe(true);
    });
});
