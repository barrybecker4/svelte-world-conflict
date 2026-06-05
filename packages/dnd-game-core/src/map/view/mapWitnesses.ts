import type { ExplorationMap } from '../types';

export function anchorLocationForWitnesses(
    map: ExplorationMap,
    witnessingSlots: number[]
): string | undefined {
    const counts = new Map<string, number>();
    for (const slot of witnessingSlots) {
        const locId = map.positions[String(slot)];
        if (locId) counts.set(locId, (counts.get(locId) ?? 0) + 1);
    }
    let best: string | undefined;
    let max = 0;
    for (const [locId, n] of counts) {
        if (n > max) {
            max = n;
            best = locId;
        }
    }
    if (best) return best;
    const keys = Object.keys(map.locations);
    return keys.length > 0 ? keys[0] : undefined;
}
