import { advanceChain } from './chain';
import { WOTS_CHAIN_LENGTH, messageToDigits } from './digits';
import type { WotsPublic, WotsSignature } from './types';

export function verifyWots(publicKey: WotsPublic, message: string, signature: WotsSignature): boolean {
    if (publicKey.bits !== signature.bits) return false;
    const expectedDigits = messageToDigits(publicKey.bits, message);
    if (!digitsMatch(expectedDigits, signature.digits)) return false;
    return signature.revealed.every((revealed, chainIndex) => {
        const digit = signature.digits[chainIndex]!;
        const computedEnd = advanceChain(publicKey.bits, revealed, chainIndex, digit, WOTS_CHAIN_LENGTH);
        return computedEnd === publicKey.chainEnds[chainIndex];
    });
}

function digitsMatch(left: number[], right: number[]): boolean {
    if (left.length !== right.length) return false;
    return left.every((value, index) => value === right[index]);
}
