import { toyHash } from '../hash/toyHash';
import type { SeededRandom } from '../random/seededRandom';
import type { SignaturePart, ToyDial, ToySignatureScheme, ToySizes } from '../types';
import { DEFAULT_TOY_DIAL } from '../types';

/** Verified toy lattice constants (golden tests). */
export const FALCON_Q = 11;
export const FALCON_H = 8;
export const FALCON_GOOD_BASIS: [Vec2, Vec2] = [
    [3, 1],
    [-2, 3]
];
export const FALCON_PUBLIC_BASIS: [Vec2, Vec2] = [
    [11, 0],
    [-8, 1]
];
export const FALCON_BOUND = 3.5;

export type Vec2 = [number, number];

export interface FalconPublicKey {
    h: number;
    q: number;
    bound: number;
    gaussianEnabled: boolean;
}

export interface FalconSecret {
    h: number;
    q: number;
    goodBasis: [Vec2, Vec2];
    bound: number;
    gaussianEnabled: boolean;
}

export interface FalconSignature {
    short: Vec2;
    salt: number;
    target: number;
}

export function inLattice(a: number, b: number, h: number, q: number): boolean {
    return (((a + b * h) % q) + q) % q === 0;
}

function modQ(value: number, q: number): number {
    return ((value % q) + q) % q;
}

function dot(left: Vec2, right: Vec2): number {
    return left[0] * right[0] + left[1] * right[1];
}

function scale(vector: Vec2, scalar: number): Vec2 {
    return [vector[0] * scalar, vector[1] * scalar];
}

function add(left: Vec2, right: Vec2): Vec2 {
    return [left[0] + right[0], left[1] + right[1]];
}

function sub(left: Vec2, right: Vec2): Vec2 {
    return [left[0] - right[0], left[1] - right[1]];
}

function norm(vector: Vec2): number {
    return Math.sqrt(vector[0] * vector[0] + vector[1] * vector[1]);
}

/** Nearest-plane (Babai) using a basis. */
export function babaiRound(target: Vec2, basis: [Vec2, Vec2], gaussian: boolean, random?: SeededRandom): Vec2 {
    const b1 = basis[0];
    const b0 = basis[1];
    // Gram-Schmidt-ish 2D nearest plane
    const coeff1 = dot(target, b1) / dot(b1, b1);
    const rounded1 = gaussianRound(coeff1, gaussian, random);
    const after1 = sub(target, scale(b1, rounded1));
    const coeff0 = dot(after1, b0) / dot(b0, b0);
    const rounded0 = gaussianRound(coeff0, gaussian, random);
    return add(scale(b0, rounded0), scale(b1, rounded1));
}

function gaussianRound(value: number, gaussian: boolean, random?: SeededRandom): number {
    if (!gaussian || !random) return Math.round(value);
    const floor = Math.floor(value);
    const fraction = value - floor;
    if (random.next() < fraction) return floor + 1;
    return floor;
}

export function signWithBasis(target: Vec2, basis: [Vec2, Vec2], gaussian: boolean, random?: SeededRandom): Vec2 {
    const latticePoint = babaiRound(target, basis, gaussian, random);
    return sub(target, latticePoint);
}

export const falconScheme: ToySignatureScheme<FalconPublicKey, FalconSecret, FalconSignature> = {
    id: 'falcon',
    simplifiedNotes: [
        '2D NTRU-style toy — Gauss reduction breaks it instantly; dimension dial teaches why real Falcon uses dim 512.',
        'Gaussian sampling keeps the signature cloud round; deterministic rounding leaks the basis.'
    ],
    generateKeys(random, dial: ToyDial = DEFAULT_TOY_DIAL) {
        void random;
        return {
            publicKey: {
                h: FALCON_H,
                q: FALCON_Q,
                bound: FALCON_BOUND,
                gaussianEnabled: dial.lattice.gaussianEnabled
            },
            secret: {
                h: FALCON_H,
                q: FALCON_Q,
                goodBasis: FALCON_GOOD_BASIS,
                bound: FALCON_BOUND,
                gaussianEnabled: dial.lattice.gaussianEnabled
            }
        };
    },
    sign(secret, message, random) {
        const salt = random.nextInt(1 << 16);
        const targetScalar = toyHash(16, message, salt) % secret.q;
        const target: Vec2 = [targetScalar, 0];
        const short = signWithBasis(target, secret.goodBasis, secret.gaussianEnabled, random);
        return {
            signature: { short, salt, target: targetScalar },
            secret
        };
    },
    verify(publicKey, message, signature) {
        const expected = toyHash(16, message, signature.salt) % publicKey.q;
        if (expected !== signature.target) return false;
        const check = modQ(signature.short[0] + signature.short[1] * publicKey.h, publicKey.q);
        if (check !== signature.target) return false;
        return norm(signature.short) <= publicKey.bound;
    },
    describeSignature(signature): SignaturePart[] {
        return [
            { label: 's', value: `(${signature.short[0]}, ${signature.short[1]})` },
            { label: 'salt', value: String(signature.salt) }
        ];
    },
    measureSizes(): ToySizes {
        return { signatureUnits: 3, publicKeyUnits: 1 };
    }
};

export function maxNormForBasis(basis: [Vec2, Vec2], q: number, samples: number, random: SeededRandom): number {
    let max = 0;
    for (let index = 0; index < samples; index++) {
        const target: Vec2 = [random.nextInt(q), 0];
        const short = signWithBasis(target, basis, false);
        const length = norm(short);
        if (length > max) max = length;
    }
    return max;
}
