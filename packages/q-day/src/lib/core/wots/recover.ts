import { advanceChain } from './chain';
import { WOTS_CHAIN_LENGTH } from './digits';
import type { WotsPublic, WotsSignature } from './types';

/** Reconstruct WOTS public chain ends from a signature (hash forward remaining steps). */
export function recoverWotsPublic(signature: WotsSignature): WotsPublic {
    const chainEnds = signature.revealed.map((revealed, chainIndex) => {
        const digit = signature.digits[chainIndex]!;
        return advanceChain(signature.bits, revealed, chainIndex, digit, WOTS_CHAIN_LENGTH);
    });
    return { bits: signature.bits, chainEnds };
}
