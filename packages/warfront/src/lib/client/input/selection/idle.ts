import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import type { StructureState, UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';

function sortById<T extends { id: string }>(items: T[]): T[] {
    items.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return items;
}

/**
 * Next id after `cursor` in a sorted idle list (round-robin). Wraps; null when empty.
 * The cursor need not still be idle: a just-ordered unit can look idle until the server
 * echoes its order, and must not be picked again on the next press.
 */
export function nextIdleId(idleIds: string[], cursor: string | null): string | null {
    if (idleIds.length === 0) return null;
    if (cursor !== null) {
        const next = idleIds.find(id => id > cursor);
        if (next !== undefined) return next;
    }
    return idleIds[0]!;
}

/**
 * Own idle engineers (buildPower > 0, no orders), sorted by id for stable cycling.
 * `exclude` holds units whose order was sent but not yet echoed by the server.
 */
export function listIdleEngineers(
    state: WarfrontState,
    slot: number | null,
    exclude?: ReadonlySet<string>
): UnitState[] {
    if (slot === null) return [];
    const idle: UnitState[] = [];
    for (const id of Object.keys(state.units)) {
        const u = state.units[id]!;
        if (u.owner !== slot) continue;
        if (UNIT_TYPES[u.type].buildPower <= 0) continue;
        if (u.orders.length > 0) continue;
        if (exclude?.has(id)) continue;
        idle.push(u);
    }
    return sortById(idle);
}

/** Next idle engineer id after `cursor` (round-robin by id). Null when none idle. */
export function nextIdleEngineerId(
    state: WarfrontState,
    slot: number | null,
    cursor: string | null,
    exclude?: ReadonlySet<string>
): string | null {
    return nextIdleId(
        listIdleEngineers(state, slot, exclude).map(u => u.id),
        cursor
    );
}

/** Own completed factories with no production and empty queue, sorted by id for stable cycling. */
export function listIdleFactories(state: WarfrontState, slot: number | null): StructureState[] {
    if (slot === null) return [];
    const idle: StructureState[] = [];
    for (const id of Object.keys(state.structures)) {
        const s = state.structures[id]!;
        if (s.owner !== slot) continue;
        if (!STRUCTURE_TYPES[s.type].isFactory) continue;
        if (s.buildProgress < 1) continue;
        if (s.production !== null || s.buildQueue.length > 0) continue;
        idle.push(s);
    }
    return sortById(idle);
}

/** Next idle factory id after `cursor` (round-robin by id). Null when none idle. */
export function nextIdleFactoryId(state: WarfrontState, slot: number | null, cursor: string | null): string | null {
    return nextIdleId(
        listIdleFactories(state, slot).map(s => s.id),
        cursor
    );
}
