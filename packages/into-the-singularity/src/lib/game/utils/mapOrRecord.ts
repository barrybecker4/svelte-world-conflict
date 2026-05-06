/**
 * Helpers for collections that may arrive as either a Map or a plain Record after
 * deserialization races (e.g. WebSocket payloads still in object form, KV blobs that
 * have not yet been hydrated). Centralized so callers do not have to repeat the
 * `instanceof Map` branch.
 */

export type MapOrRecord<V> = Map<string, V> | Record<string, V>;

export function valuesOf<V>(coll: MapOrRecord<V> | null | undefined): V[] {
    if (!coll) return [];
    if (coll instanceof Map) return Array.from(coll.values());
    return Object.values(coll);
}

export function keysOf<V>(coll: MapOrRecord<V> | null | undefined): string[] {
    if (!coll) return [];
    if (coll instanceof Map) return Array.from(coll.keys());
    return Object.keys(coll);
}

export function getById<V>(coll: MapOrRecord<V> | null | undefined, id: string): V | undefined {
    if (!coll) return undefined;
    if (coll instanceof Map) return coll.get(id);
    return coll[id];
}

export function hasId<V>(coll: MapOrRecord<V> | null | undefined, id: string): boolean {
    if (!coll) return false;
    if (coll instanceof Map) return coll.has(id);
    return id in coll;
}

/**
 * Always return a Map view (existing Maps are returned as-is; objects are wrapped).
 * Does not mutate the input.
 */
export function asMap<V>(coll: MapOrRecord<V> | null | undefined): Map<string, V> {
    if (!coll) return new Map();
    if (coll instanceof Map) return coll;
    return new Map(Object.entries(coll));
}
