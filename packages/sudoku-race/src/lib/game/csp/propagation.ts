import type { CellKey } from '../grid/keys';
import type { GridComponents, ValuesMap } from './types';

function mergeInto(target: ValuesMap, patch: ValuesMap): void {
    Object.assign(target, patch);
}

function eliminateFromPeers(
    comps: GridComponents,
    key: CellKey,
    digit: number,
    values: ValuesMap
): ValuesMap | null {
    for (const peer of comps.peers[key]!) {
        const eliminated = eliminate(comps, peer, digit, values);
        if (!eliminated) return null;
        mergeInto(values, eliminated);
    }
    return values;
}

function propagateSoleCandidate(
    comps: GridComponents,
    key: CellKey,
    sole: number,
    values: ValuesMap
): ValuesMap | null {
    return eliminateFromPeers(comps, key, sole, values);
}

function propagateNakedSingles(
    comps: GridComponents,
    key: CellKey,
    value: number,
    values: ValuesMap
): ValuesMap | null {
    for (const unit of comps.unitsByCell[key]!) {
        const places = unit.filter(u => values[u]?.has(value));
        if (places.length === 0) return null;
        if (places.length === 1) {
            const place = places[0]!;
            const placeCandidates = values[place];
            if (placeCandidates && placeCandidates.size > 1) {
                const assigned = assign(comps, place, value, values);
                if (!assigned) return null;
                mergeInto(values, assigned);
            }
        }
    }
    return values;
}

export function assign(
    comps: GridComponents,
    key: CellKey,
    value: number,
    values: ValuesMap
): ValuesMap | null {
    const candidates = values[key];
    if (!candidates?.has(value)) return null;
    const next: ValuesMap = { ...values, [key]: new Set([value]) };
    if (!eliminateFromPeers(comps, key, value, next)) return null;
    return next;
}

export function eliminate(
    comps: GridComponents,
    key: CellKey,
    value: number,
    values: ValuesMap
): ValuesMap | null {
    const candidates = values[key];
    if (!candidates?.has(value)) return values;
    const remaining = new Set(candidates);
    remaining.delete(value);
    if (remaining.size === 0) return null;

    const next: ValuesMap = { ...values, [key]: remaining };

    if (remaining.size === 1) {
        const sole = [...remaining][0]!;
        if (!propagateSoleCandidate(comps, key, sole, next)) return null;
    }

    if (!propagateNakedSingles(comps, key, value, next)) return null;
    return next;
}
