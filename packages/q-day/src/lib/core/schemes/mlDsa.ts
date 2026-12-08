import { toyHash } from '../hash/toyHash';
import type { SeededRandom } from '../random/seededRandom';
import type { SignaturePart, ToyDial, ToySignatureScheme, ToySizes } from '../types';
import { DEFAULT_TOY_DIAL } from '../types';

export const ML_DSA_Q = 97;
export const ML_DSA_GAMMA = 10;
export const ML_DSA_BETA = 2;
export const ML_DSA_HIGHBIT_DIV = 8;

export type Vec2 = [number, number];
export type Mat2 = [Vec2, Vec2];

export interface MlDsaPublicKey {
    matrix: Mat2;
    publicVector: Vec2;
    challengeBits: number;
    rejectionEnabled: boolean;
}

export interface MlDsaSecret {
    matrix: Mat2;
    secretVector: Vec2;
    errorVector: Vec2;
    challengeBits: number;
    rejectionEnabled: boolean;
}

export interface MlDsaSignature {
    response: Vec2;
    challenge: number;
    tryCount: number;
}

function modQ(value: number): number {
    return ((value % ML_DSA_Q) + ML_DSA_Q) % ML_DSA_Q;
}

function highBits(value: number): number {
    return Math.floor(modQ(value) / ML_DSA_HIGHBIT_DIV);
}

function mulMatVec(matrix: Mat2, vector: Vec2): Vec2 {
    return [
        modQ(matrix[0][0] * vector[0] + matrix[0][1] * vector[1]),
        modQ(matrix[1][0] * vector[0] + matrix[1][1] * vector[1])
    ];
}

function addVec(left: Vec2, right: Vec2): Vec2 {
    return [modQ(left[0] + right[0]), modQ(left[1] + right[1])];
}

function subVec(left: Vec2, right: Vec2): Vec2 {
    return [modQ(left[0] - right[0]), modQ(left[1] - right[1])];
}

function scaleVec(vector: Vec2, scalar: number): Vec2 {
    return [modQ(vector[0] * scalar), modQ(vector[1] * scalar)];
}

function centered(value: number): number {
    const reduced = modQ(value);
    if (reduced > ML_DSA_Q / 2) return reduced - ML_DSA_Q;
    return reduced;
}

function sampleBound(random: SeededRandom, min: number, max: number): number {
    return min + random.nextInt(max - min + 1);
}

function sampleVec(random: SeededRandom, min: number, max: number): Vec2 {
    return [sampleBound(random, min, max), sampleBound(random, min, max)];
}

function hashToChallenge(high: Vec2, message: string, challengeBits: number): number {
    const raw = toyHash(Math.max(challengeBits, 1), 'chal', high[0], high[1], message);
    if (challengeBits <= 1) return raw & 1 ? 1 : -1;
    const mask = (1 << challengeBits) - 1;
    return (raw & mask) === 0 ? -1 : 1;
}

export const mlDsaScheme: ToySignatureScheme<MlDsaPublicKey, MlDsaSecret, MlDsaSignature> = {
    id: 'ml-dsa',
    simplifiedNotes: [
        '2D toy Fiat-Shamir with aborts — insecure in 2D on purpose.',
        'Real ML-DSA uses a 256-bit challenge; toy challengeBits default to 1.'
    ],
    generateKeys(random, dial: ToyDial = DEFAULT_TOY_DIAL) {
        const matrix: Mat2 = [
            [sampleBound(random, 1, ML_DSA_Q - 1), sampleBound(random, 1, ML_DSA_Q - 1)],
            [sampleBound(random, 1, ML_DSA_Q - 1), sampleBound(random, 1, ML_DSA_Q - 1)]
        ];
        const secretVector = sampleVec(random, -2, 2);
        const errorVector = sampleVec(random, -1, 1);
        const publicVector = addVec(mulMatVec(matrix, secretVector), errorVector);
        return {
            publicKey: {
                matrix,
                publicVector,
                challengeBits: dial.challengeBits,
                rejectionEnabled: dial.lattice.rejectionEnabled
            },
            secret: {
                matrix,
                secretVector,
                errorVector,
                challengeBits: dial.challengeBits,
                rejectionEnabled: dial.lattice.rejectionEnabled
            }
        };
    },
    sign(secret, message, random) {
        return signWithReject(secret, message, random);
    },
    verify(publicKey, message, signature) {
        const bound = ML_DSA_GAMMA - ML_DSA_BETA;
        if (Math.abs(centered(signature.response[0])) > bound) return false;
        if (Math.abs(centered(signature.response[1])) > bound) return false;
        const az = mulMatVec(publicKey.matrix, signature.response);
        const ct = scaleVec(publicKey.publicVector, signature.challenge);
        const reconstructed = subVec(az, ct);
        const high = [highBits(reconstructed[0]), highBits(reconstructed[1])] as Vec2;
        const expected = hashToChallenge(high, message, publicKey.challengeBits);
        return expected === signature.challenge;
    },
    describeSignature(signature): SignaturePart[] {
        return [
            { label: 'z', value: `(${signature.response[0]}, ${signature.response[1]})` },
            { label: 'c', value: String(signature.challenge) },
            { label: 'tries', value: String(signature.tryCount) }
        ];
    },
    measureSizes(): ToySizes {
        return { signatureUnits: 3, publicKeyUnits: 6 };
    }
};

function signWithReject(
    secret: MlDsaSecret,
    message: string,
    random: SeededRandom
): { signature: MlDsaSignature; secret: MlDsaSecret } {
    const maxTries = 64;
    for (let tryCount = 1; tryCount <= maxTries; tryCount++) {
        const attempt = trySignOnce(secret, message, random, tryCount);
        if (attempt) return { signature: attempt, secret };
    }
    // Last resort without rejection (still deterministic from RNG state)
    const forced = trySignOnce({ ...secret, rejectionEnabled: false }, message, random, maxTries)!;
    return { signature: forced, secret };
}

function trySignOnce(
    secret: MlDsaSecret,
    message: string,
    random: SeededRandom,
    tryCount: number
): MlDsaSignature | null {
    const mask = sampleVec(random, -ML_DSA_GAMMA, ML_DSA_GAMMA);
    const commitment = mulMatVec(secret.matrix, mask);
    const high = [highBits(commitment[0]), highBits(commitment[1])] as Vec2;
    const challenge = hashToChallenge(high, message, secret.challengeBits);
    const response = addVec(mask, scaleVec(secret.secretVector, challenge));
    const centeredResponse: Vec2 = [centered(response[0]), centered(response[1])];
    const bound = ML_DSA_GAMMA - ML_DSA_BETA;
    const leaks = Math.abs(centeredResponse[0]) > bound || Math.abs(centeredResponse[1]) > bound;
    const check = subVec(commitment, scaleVec(secret.errorVector, challenge));
    const highCheck = [highBits(check[0]), highBits(check[1])] as Vec2;
    const failsVerify = highCheck[0] !== high[0] || highCheck[1] !== high[1];
    if (secret.rejectionEnabled && (leaks || failsVerify)) return null;
    return {
        response: centeredResponse,
        challenge,
        tryCount
    };
}

/** Averaging attacker helper: estimate secret from c*z samples. */
export function averageSecretEstimate(samples: Array<{ challenge: number; response: Vec2 }>): Vec2 {
    if (samples.length === 0) return [0, 0];
    let sumX = 0;
    let sumY = 0;
    for (const sample of samples) {
        sumX += sample.challenge * sample.response[0];
        sumY += sample.challenge * sample.response[1];
    }
    return [sumX / samples.length, sumY / samples.length];
}
