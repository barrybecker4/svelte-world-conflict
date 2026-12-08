import { advanceChain } from './chain';
import { messageToDigits } from './digits';
import type { WotsSecret, WotsSignature } from './types';

export function signWots(secret: WotsSecret, message: string): WotsSignature {
    const digits = messageToDigits(secret.bits, message);
    const revealed = digits.map((digit, chainIndex) =>
        advanceChain(secret.bits, secret.chainStarts[chainIndex]!, chainIndex, 0, digit)
    );
    return {
        bits: secret.bits,
        digits: [...digits],
        revealed
    };
}
