import { describe, expect, it } from 'vitest';
import { SeededRandom } from '../random/seededRandom';
import { DEFAULT_TOY_DIAL } from '../types';
import { schnorrScheme } from './schnorr';
import { slhDsaScheme } from './slhDsa';
import { restoreFromBackup, shrincsScheme } from './shrincs';
import { averageSecretEstimate, mlDsaScheme, type MlDsaSignature, type Vec2 } from './mlDsa';
import {
    FALCON_GOOD_BASIS,
    FALCON_H,
    FALCON_PUBLIC_BASIS,
    FALCON_Q,
    falconScheme,
    inLattice,
    maxNormForBasis,
    signWithBasis
} from './falcon';
import { forgeableMessages } from '../wots';
import { createShorAttacker } from '../attackers';

describe('Schnorr toy', () => {
    it('signs and verifies deterministically by seed', () => {
        const first = schnorrScheme.generateKeys(new SeededRandom(3));
        const second = schnorrScheme.generateKeys(new SeededRandom(3));
        expect(first.publicKey).toEqual(second.publicKey);
        const signed = schnorrScheme.sign(first.secret, 'pay', new SeededRandom(9));
        expect(schnorrScheme.verify(first.publicKey, 'pay', signed.signature)).toBe(true);
        expect(schnorrScheme.verify(first.publicKey, 'no', signed.signature)).toBe(false);
    });

    it('Shor recovers the secret', () => {
        const keys = schnorrScheme.generateKeys(new SeededRandom(5));
        const attacker = createShorAttacker(keys.publicKey.point);
        const result = attacker.step();
        expect(result.forged).toBe(true);
        expect(result.detail).toContain(`secret=${keys.secret.scalar}`);
    });
});

describe('SLH-DSA toy', () => {
    it('verifies one-layer signatures', () => {
        const dial = { ...DEFAULT_TOY_DIAL, layers: 1 as const, treeHeight: 3 };
        const keys = slhDsaScheme.generateKeys(new SeededRandom(21), dial);
        const signed = slhDsaScheme.sign(keys.secret, 'msg-a', new SeededRandom(22));
        expect(slhDsaScheme.verify(keys.publicKey, 'msg-a', signed.signature)).toBe(true);
        expect(slhDsaScheme.verify(keys.publicKey, 'msg-b', signed.signature)).toBe(false);
    });

    it('verifies two-layer signatures', () => {
        const dial = { ...DEFAULT_TOY_DIAL, layers: 2 as const, treeHeight: 2 };
        const keys = slhDsaScheme.generateKeys(new SeededRandom(31), dial);
        const signed = slhDsaScheme.sign(keys.secret, 'deep', new SeededRandom(32));
        expect(slhDsaScheme.verify(keys.publicKey, 'deep', signed.signature)).toBe(true);
    });
});

describe('SHRINCS toy', () => {
    it('stateful path verifies and naive restore enables reuse forgery', () => {
        const keys = shrincsScheme.generateKeys(new SeededRandom(41), {
            ...DEFAULT_TOY_DIAL,
            ticketCount: 4
        });
        const first = shrincsScheme.sign(keys.secret, 'spend-1', new SeededRandom(1));
        expect(first.signature.kind).toBe('stateful');
        expect(shrincsScheme.verify(keys.publicKey, 'spend-1', first.signature)).toBe(true);

        const afterOne = first.secret;
        const restored = restoreFromBackup(afterOne, 'naive');
        const second = shrincsScheme.sign(restored, 'spend-2', new SeededRandom(2));
        expect(second.signature.kind).toBe('stateful');
        if (first.signature.kind !== 'stateful' || second.signature.kind !== 'stateful') {
            throw new Error('expected stateful');
        }
        expect(first.signature.ticketIndex).toBe(second.signature.ticketIndex);
        const forgeable = forgeableMessages([first.signature.wotsSignature, second.signature.wotsSignature], 4);
        expect(forgeable.length).toBeGreaterThan(1);
    });

    it('careful restore uses fallback only', () => {
        const keys = shrincsScheme.generateKeys(new SeededRandom(42), DEFAULT_TOY_DIAL);
        const after = shrincsScheme.sign(keys.secret, 'a', new SeededRandom(1)).secret;
        const careful = restoreFromBackup(after, 'careful');
        const signed = shrincsScheme.sign(careful, 'b', new SeededRandom(2));
        expect(signed.signature.kind).toBe('fallback');
        expect(shrincsScheme.verify(keys.publicKey, 'b', signed.signature)).toBe(true);
    });

    it('never wraps a spent ticket book and keeps verifying under the same TOY public key', () => {
        const keys = shrincsScheme.generateKeys(new SeededRandom(19), { ...DEFAULT_TOY_DIAL, ticketCount: 4 });
        let secret = keys.secret;
        for (let i = 0; i < 7; i++) {
            const message = `payment-${i}`;
            const signed = shrincsScheme.sign(secret, message, new SeededRandom(i));
            if (i < 4) {
                expect(signed.signature).toMatchObject({ kind: 'stateful', ticketIndex: i });
            } else {
                expect(signed.signature.kind).toBe('fallback');
            }
            expect(shrincsScheme.verify(keys.publicKey, message, signed.signature)).toBe(true);
            secret = signed.secret;
        }
        expect(secret.device.nextTicket).toBe(4);
    });
});

describe('ML-DSA toy', () => {
    it('honest signatures always verify', () => {
        const dial = {
            ...DEFAULT_TOY_DIAL,
            lattice: { ...DEFAULT_TOY_DIAL.lattice, rejectionEnabled: true }
        };
        let ok = 0;
        const trials = 200;
        for (let seed = 0; seed < trials; seed++) {
            const keys = mlDsaScheme.generateKeys(new SeededRandom(seed), dial);
            const signed = mlDsaScheme.sign(keys.secret, `m${seed}`, new SeededRandom(seed + 99));
            if (mlDsaScheme.verify(keys.publicKey, `m${seed}`, signed.signature)) ok += 1;
        }
        expect(ok).toBe(trials);
    });

    it('averaging recovers secret only with rejection off', () => {
        const offDial = {
            ...DEFAULT_TOY_DIAL,
            lattice: { ...DEFAULT_TOY_DIAL.lattice, rejectionEnabled: false }
        };
        const onDial = {
            ...DEFAULT_TOY_DIAL,
            lattice: { ...DEFAULT_TOY_DIAL.lattice, rejectionEnabled: true }
        };
        // Seed 2 yields a non-zero secret so the leak demo is meaningful.
        const offEstimate = collectEstimate(offDial, 150, 2);
        const onEstimate = collectEstimate(onDial, 150, 2);
        const offError = Math.hypot(offEstimate.delta[0], offEstimate.delta[1]);
        const onError = Math.hypot(onEstimate.delta[0], onEstimate.delta[1]);
        const onNorm = Math.hypot(onEstimate.estimate[0], onEstimate.estimate[1]);
        expect(Math.hypot(...offEstimate.secret)).toBeGreaterThan(0.5);
        expect(offError).toBeLessThan(1.0);
        expect(onNorm).toBeLessThan(1.0);
        expect(onError).toBeGreaterThan(1.5);
    });
});

function collectEstimate(dial: typeof DEFAULT_TOY_DIAL, count: number, keySeed = 2) {
    const keys = mlDsaScheme.generateKeys(new SeededRandom(keySeed), dial);
    const samples: Array<{ challenge: number; response: Vec2 }> = [];
    const random = new SeededRandom(100);
    for (let index = 0; index < count; index++) {
        const signed = mlDsaScheme.sign(keys.secret, `x${index}`, random);
        const signature: MlDsaSignature = signed.signature;
        samples.push({ challenge: signature.challenge, response: signature.response });
    }
    const estimate = averageSecretEstimate(samples);
    const secret = keys.secret.secretVector;
    return {
        estimate,
        secret,
        delta: [estimate[0] - secret[0], estimate[1] - secret[1]] as Vec2
    };
}

describe('Falcon toy', () => {
    it('basis vectors lie in the lattice', () => {
        for (const vector of [...FALCON_GOOD_BASIS, ...FALCON_PUBLIC_BASIS]) {
            expect(inLattice(vector[0], vector[1], FALCON_H, FALCON_Q)).toBe(true);
        }
    });

    it('good basis has smaller max norm than public basis', () => {
        const random = new SeededRandom(3);
        const good = maxNormForBasis(FALCON_GOOD_BASIS, FALCON_Q, 40, random);
        const pub = maxNormForBasis(FALCON_PUBLIC_BASIS, FALCON_Q, 40, new SeededRandom(3));
        expect(good).toBeLessThan(pub);
        expect(good).toBeLessThanOrEqual(3);
    });

    it('honest signing usually verifies; public basis can fail the bound', () => {
        const keys = falconScheme.generateKeys(new SeededRandom(1), {
            ...DEFAULT_TOY_DIAL,
            lattice: { ...DEFAULT_TOY_DIAL.lattice, gaussianEnabled: false }
        });
        let honestOk = 0;
        const trials = 40;
        for (let index = 0; index < trials; index++) {
            const signed = falconScheme.sign(keys.secret, `m${index}`, new SeededRandom(index + 10));
            if (falconScheme.verify(keys.publicKey, `m${index}`, signed.signature)) {
                honestOk += 1;
            }
        }
        expect(honestOk / trials).toBeGreaterThanOrEqual(0.95);

        let publicFail = false;
        for (let target = 0; target < FALCON_Q; target++) {
            const short = signWithBasis([target, 0], FALCON_PUBLIC_BASIS, false);
            const length = Math.hypot(short[0], short[1]);
            if (length > keys.publicKey.bound) {
                publicFail = true;
                break;
            }
        }
        expect(publicFail).toBe(true);
    });
});
