import type { CellKey } from '../grid/keys';
import type { GridComponents, ValuesMap } from './types';

export function assign(comps: GridComponents, key: CellKey, value: number, values: ValuesMap): ValuesMap | null {
    const candidates = values[key];
    if (!candidates?.has(value)) return null;
    const next: ValuesMap = { ...values, [key]: new Set([value]) };
    for (const peer of comps.peers[key]!) {
        const eliminated = eliminate(comps, peer, value, next);
        if (!eliminated) return null;
        Object.assign(next, eliminated);
    }
    return next;
}

export function eliminate(comps: GridComponents, key: CellKey, value: number, values: ValuesMap): ValuesMap | null {
    const candidates = values[key];
    if (!candidates?.has(value)) return values;
    const remaining = new Set(candidates);
    remaining.delete(value);
    if (remaining.size === 0) return null;

    const next: ValuesMap = { ...values, [key]: remaining };

    if (remaining.size === 1) {
        const sole = [...remaining][0]!;
        for (const peer of comps.peers[key]!) {
            const eliminated = eliminate(comps, peer, sole, next);
            if (!eliminated) return null;
            Object.assign(next, eliminated);
        }
    }

    for (const unit of comps.units) {
        if (!unit.includes(key)) continue;
        const places = unit.filter(u => values[u]?.has(value));
        if (places.length === 0) return null;
        if (places.length === 1) {
            const place = places[0]!;
            const placeCandidates = next[place];
            if (placeCandidates && placeCandidates.size > 1) {
                const assigned = assign(comps, place, value, next);
                if (!assigned) return null;
                Object.assign(next, assigned);
            }
        }
    }

    return next;
}
