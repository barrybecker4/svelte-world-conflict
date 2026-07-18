import { FORCE_COUNT_KNOWN_FACT } from './constants';
import type { ForceRecord } from './types';

/** Coarse public size label when exact count is not revealed. */
export function forceSizeBand(count: number): string {
    if (count <= 0) return 'none';
    if (count === 1) return 'one';
    if (count <= 3) return 'a few';
    if (count <= 9) return 'a handful';
    if (count <= 19) return 'a dozen or so';
    if (count <= 49) return 'dozens';
    if (count <= 99) return 'scores';
    if (count <= 249) return 'about a hundred';
    if (count <= 999) return 'hundreds';
    return 'a vast host';
}

export function forceCountIsKnown(force: Pick<ForceRecord, 'knownFacts'>): boolean {
    return force.knownFacts.includes(FORCE_COUNT_KNOWN_FACT);
}

/** Player-facing size: exact count only when `count-known` is in knownFacts. */
export function publicForceSize(force: Pick<ForceRecord, 'count' | 'knownFacts'>): string {
    if (forceCountIsKnown(force)) return String(force.count);
    return forceSizeBand(force.count);
}
