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

/**
 * Cycle key for idle factories: real factories first, the Command Nexus last.
 * The Nexus counts as a factory (it builds engineers), but "Select idle factory" should
 * land on a Land Factory before it.
 */
function factoryCycleKey(s: StructureState): string {
    return `${s.type === 'hq' ? 1 : 0}:${s.id}`;
}

/** Own completed factories with no production and empty queue; Command Nexus last, then by id. */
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
    return idle.sort((a, b) => {
        const ka = factoryCycleKey(a);
        const kb = factoryCycleKey(b);
        return ka < kb ? -1 : ka > kb ? 1 : 0;
    });
}

/** Next idle factory id after `cursor` (round-robin, Command Nexus last). Null when none idle. */
export function nextIdleFactoryId(state: WarfrontState, slot: number | null, cursor: string | null): string | null {
    const idle = listIdleFactories(state, slot);
    const cursorStructure = cursor !== null ? state.structures[cursor] : undefined;
    const cursorKey = cursorStructure ? factoryCycleKey(cursorStructure) : cursor;
    const key = nextIdleId(idle.map(factoryCycleKey), cursorKey);
    return key === null ? null : key.slice(key.indexOf(':') + 1);
}
