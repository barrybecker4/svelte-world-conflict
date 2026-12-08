import type { SeededRandom } from '../random/seededRandom';
import { chainPublicValue } from './chain';
import { WOTS_CHAIN_COUNT } from './digits';
import type { WotsPublic, WotsSecret } from './types';

export function generateWotsKeys(
    random: SeededRandom,
    bits: number
): {
    publicKey: WotsPublic;
    secret: WotsSecret;
} {
    const chainStarts: number[] = [];
    for (let chainIndex = 0; chainIndex < WOTS_CHAIN_COUNT; chainIndex++) {
        const maxExclusive = 1 << bits;
        chainStarts.push(random.nextInt(maxExclusive));
    }
    const chainEnds = chainStarts.map((start, chainIndex) => chainPublicValue(bits, start, chainIndex));
    return {
        publicKey: { bits, chainEnds },
        secret: { bits, chainStarts }
    };
}
