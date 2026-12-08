import { WOTS_CHAIN_COUNT, digitsFromDigest } from './digits';
import type { WotsSignature } from './types';

/** Minimum revealed position per chain across signatures (attacker view). */
export function minimumRevealedPositions(signatures: WotsSignature[]): number[] {
    const mins = Array.from({ length: WOTS_CHAIN_COUNT }, () => Number.POSITIVE_INFINITY);
    for (const signature of signatures) {
        for (let chainIndex = 0; chainIndex < WOTS_CHAIN_COUNT; chainIndex++) {
            const digit = signature.digits[chainIndex]!;
            const current = mins[chainIndex]!;
            if (digit < current) mins[chainIndex] = digit;
        }
    }
    return mins.map(value => (Number.isFinite(value) ? value : 0));
}

/**
 * Digests (0..15 for 4-bit) forgeable given the revealed ladder mins.
 * A message is forgeable if every digit is at least the minimum revealed position.
 */
export function forgeableDigests(signatures: WotsSignature[], bits = 4): number[] {
    if (signatures.length === 0) return [];
    const mins = minimumRevealedPositions(signatures);
    const maxExclusive = 1 << bits;
    const forgeable: number[] = [];
    for (let digest = 0; digest < maxExclusive; digest++) {
        const digits = digitsFromDigest(digest);
        const ok = digits.every((digit, chainIndex) => digit >= mins[chainIndex]!);
        if (ok) forgeable.push(digest);
    }
    return forgeable;
}

export function forgeableMessages(signatures: WotsSignature[], bits = 4): number[] {
    return forgeableDigests(signatures, bits);
}
