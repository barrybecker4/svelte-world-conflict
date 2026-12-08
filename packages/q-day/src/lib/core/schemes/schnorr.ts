import type { SeededRandom } from '../random/seededRandom';
import type { SignaturePart, ToyDial, ToySignatureScheme, ToySizes } from '../types';
import { DEFAULT_TOY_DIAL } from '../types';
import { toyHash } from '../hash/toyHash';

/** Field prime; generator has order FIELD_PRIME - 1. */
export const SCHNORR_FIELD = 97;
export const SCHNORR_ORDER = SCHNORR_FIELD - 1;
export const SCHNORR_GENERATOR = 5;

export interface SchnorrPublicKey {
    point: number;
}

export interface SchnorrSecret {
    scalar: number;
}

export interface SchnorrSignature {
    commitment: number;
    response: number;
}

export function modPow(base: number, exponent: number, modulus: number): number {
    let result = 1;
    let current = ((base % modulus) + modulus) % modulus;
    let remaining = ((exponent % SCHNORR_ORDER) + SCHNORR_ORDER) % SCHNORR_ORDER;
    while (remaining > 0) {
        if (remaining & 1) result = (result * current) % modulus;
        current = (current * current) % modulus;
        remaining >>= 1;
    }
    return result;
}

export function schnorrPublicFromSecret(scalar: number): number {
    return modPow(SCHNORR_GENERATOR, scalar, SCHNORR_FIELD);
}

export const schnorrScheme: ToySignatureScheme<SchnorrPublicKey, SchnorrSecret, SchnorrSignature> = {
    id: 'schnorr',
    simplifiedNotes: [
        'Toy discrete log in a tiny prime field — breakable on purpose.',
        'Real Schnorr/ECDSA use ~256-bit groups.'
    ],
    generateKeys(random: SeededRandom, _dial: ToyDial = DEFAULT_TOY_DIAL) {
        const scalar = 1 + random.nextInt(SCHNORR_ORDER - 1);
        return {
            publicKey: { point: schnorrPublicFromSecret(scalar) },
            secret: { scalar }
        };
    },
    sign(secret, message, random) {
        const nonce = 1 + random.nextInt(SCHNORR_ORDER - 1);
        const commitment = modPow(SCHNORR_GENERATOR, nonce, SCHNORR_FIELD);
        const challenge = toyHash(16, message, commitment) % SCHNORR_ORDER;
        const response = (nonce + challenge * secret.scalar) % SCHNORR_ORDER;
        return {
            signature: { commitment, response },
            secret
        };
    },
    verify(publicKey, message, signature) {
        const challenge = toyHash(16, message, signature.commitment) % SCHNORR_ORDER;
        const left = modPow(SCHNORR_GENERATOR, signature.response, SCHNORR_FIELD);
        const right = (signature.commitment * modPow(publicKey.point, challenge, SCHNORR_FIELD)) % SCHNORR_FIELD;
        return left === right;
    },
    describeSignature(signature): SignaturePart[] {
        return [
            { label: 'commitment', value: String(signature.commitment) },
            { label: 'response', value: String(signature.response) }
        ];
    },
    measureSizes(): ToySizes {
        return { signatureUnits: 2, publicKeyUnits: 1 };
    }
};
