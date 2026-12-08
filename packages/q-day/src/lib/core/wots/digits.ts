import { toyHash } from '../hash/toyHash';

export const WOTS_CHAIN_LENGTH = 3;
export const WOTS_CHAIN_COUNT = 4;
export const WOTS_DIGIT_MAX = 3;

/** Split a 4-bit digest into 2 base-4 digits plus 2 checksum digits. */
export function messageToDigits(bits: number, message: string): number[] {
    const digest = toyHash(bits, 'wots-msg', message);
    const digitZero = digest & 0b11;
    const digitOne = (digest >> 2) & 0b11;
    const checksum = WOTS_DIGIT_MAX - digitZero + (WOTS_DIGIT_MAX - digitOne);
    const checkZero = checksum & 0b11;
    const checkOne = (checksum >> 2) & 0b11;
    return [digitZero, digitOne, checkZero, checkOne];
}

export function allMessageDigests(bits: number): number[] {
    const maxExclusive = 1 << bits;
    const digests: number[] = [];
    for (let value = 0; value < maxExclusive; value++) {
        digests.push(value);
    }
    return digests;
}

export function digitsFromDigest(digest: number): number[] {
    const digitZero = digest & 0b11;
    const digitOne = (digest >> 2) & 0b11;
    const checksum = WOTS_DIGIT_MAX - digitZero + (WOTS_DIGIT_MAX - digitOne);
    const checkZero = checksum & 0b11;
    const checkOne = (checksum >> 2) & 0b11;
    return [digitZero, digitOne, checkZero, checkOne];
}
