import { toyHash } from '../hash/toyHash';
import { WOTS_CHAIN_LENGTH } from './digits';

export function chainStep(bits: number, value: number, chainIndex: number, step: number): number {
    return toyHash(bits, 'wots-step', value, chainIndex, step);
}

export function advanceChain(
    bits: number,
    start: number,
    chainIndex: number,
    fromStep: number,
    toStep: number
): number {
    let current = start;
    for (let step = fromStep; step < toStep; step++) {
        current = chainStep(bits, current, chainIndex, step);
    }
    return current;
}

export function chainPublicValue(bits: number, secretStart: number, chainIndex: number): number {
    return advanceChain(bits, secretStart, chainIndex, 0, WOTS_CHAIN_LENGTH);
}
