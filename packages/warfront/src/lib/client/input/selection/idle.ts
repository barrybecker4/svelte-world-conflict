import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import type { StructureState, UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';

function sortById<T extends { id: string }>(items: T[]): T[] {
    items.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return items;
}

/** Next id when cycling a sorted idle list. Wraps; null when empty. */
export function nextIdleId(idleIds: string[], currentSelection: Set<string>): string | null {
    if (idleIds.length === 0) return null;
    if (currentSelection.size === 1) {
        const selectedId = currentSelection.values().next().value as string;
        const idx = idleIds.indexOf(selectedId);
        if (idx >= 0) return idleIds[(idx + 1) % idleIds.length]!;
    }
    return idleIds[0]!;
}

/** Own idle engineers (buildPower > 0, no orders), sorted by id for stable cycling. */
export function listIdleEngineers(state: WarfrontState, slot: number | null): UnitState[] {
    if (slot === null) return [];
    const idle: UnitState[] = [];
    for (const id of Object.keys(state.units)) {
        const u = state.units[id]!;
        if (u.owner !== slot) continue;
        if (UNIT_TYPES[u.type].buildPower <= 0) continue;
        if (u.orders.length > 0) continue;
        idle.push(u);
    }
    return sortById(idle);
}

/**
 * Next idle engineer id when cycling. If the current single selection is an idle engineer,
 * advance to the next; otherwise return the first. Wraps around. Null when none idle.
 */
export function nextIdleEngineerId(
    state: WarfrontState,
    slot: number | null,
    currentSelection: Set<string>
): string | null {
    return nextIdleId(
        listIdleEngineers(state, slot).map(u => u.id),
        currentSelection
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

/**
 * Next idle factory id when cycling. If the current single selection is an idle factory,
 * advance to the next; otherwise return the first. Wraps around. Null when none idle.
 */
export function nextIdleFactoryId(
    state: WarfrontState,
    slot: number | null,
    currentSelection: Set<string>
): string | null {
    return nextIdleId(
        listIdleFactories(state, slot).map(s => s.id),
        currentSelection
    );
}
