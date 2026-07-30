import type { Tile } from '../types';

/** Keep prior order for tiles still on the rack; append newly drawn tiles. */
export function mergeRackOrder(prevOrder: string[], rack: Tile[]): string[] {
    const ids = rack.map(t => t.id);
    const idSet = new Set(ids);
    const kept = prevOrder.filter(id => idSet.has(id));
    const keptSet = new Set(kept);
    const added = ids.filter(id => !keptSet.has(id));
    return [...kept, ...added];
}

/** Order rack tiles by id list; any missing ids are appended in rack order. */
export function orderTiles(rack: Tile[], order: string[]): Tile[] {
    const byId = new Map(rack.map(t => [t.id, t]));
    const out: Tile[] = [];
    for (const id of order) {
        const tile = byId.get(id);
        if (tile) {
            out.push(tile);
            byId.delete(id);
        }
    }
    for (const tile of byId.values()) out.push(tile);
    return out;
}

/**
 * Move `fromId` to sit immediately before `beforeId` within `order`.
 * If `beforeId` is null, move to the end.
 */
export function moveTileInOrder(
    order: string[],
    fromId: string,
    beforeId: string | null
): string[] {
    if (fromId === beforeId) return order;
    const fromIdx = order.indexOf(fromId);
    if (fromIdx < 0) return order;

    const without = order.filter(id => id !== fromId);
    if (beforeId == null) return [...without, fromId];

    const toIdx = without.indexOf(beforeId);
    if (toIdx < 0) return order;
    const next = [...without];
    next.splice(toIdx, 0, fromId);
    return next;
}

/**
 * Reorder among currently visible rack tiles, preserving relative slots of
 * hidden (e.g. drafted) tile ids in the full order.
 */
export function reorderVisibleTiles(
    fullOrder: string[],
    visibleIds: string[],
    fromId: string,
    beforeId: string | null
): string[] {
    const visibleSet = new Set(visibleIds);
    if (!visibleSet.has(fromId)) return fullOrder;
    if (beforeId != null && !visibleSet.has(beforeId)) return fullOrder;

    const visibleOrdered = fullOrder.filter(id => visibleSet.has(id));
    const nextVisible = moveTileInOrder(visibleOrdered, fromId, beforeId);

    let vi = 0;
    return fullOrder.map(id => (visibleSet.has(id) ? nextVisible[vi++]! : id));
}
