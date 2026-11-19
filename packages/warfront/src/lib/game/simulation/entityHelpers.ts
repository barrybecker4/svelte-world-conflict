import type { StructureState, UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';

export function nextEntityId(state: WarfrontState, prefix: string): string {
    return `${prefix}_${state.nextEntityId++}`;
}

export function getEntity(state: WarfrontState, id: string): UnitState | StructureState | null {
    return state.units[id] ?? state.structures[id] ?? null;
}

export function entityRadius(entity: UnitState | StructureState): number {
    if ('orders' in entity) return UNIT_TYPES[entity.type].radius;
    return STRUCTURE_TYPES[entity.type].radius;
}

export function isStructureComplete(structure: StructureState): boolean {
    return structure.buildProgress >= 1;
}

/** True once build progress has advanced — queued blueprints (progress 0) are not combat targets. */
export function isConstructionBegun(structure: StructureState): boolean {
    return structure.buildProgress > 0;
}

export function countUnits(state: WarfrontState, owner: number): number {
    let count = 0;
    for (const id of Object.keys(state.units)) {
        if (state.units[id]!.owner === owner) count++;
    }
    return count;
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
    const dx = bx - ax;
    const dy = by - ay;
    return Math.sqrt(dx * dx + dy * dy);
}

export function distSq(ax: number, ay: number, bx: number, by: number): number {
    const dx = bx - ax;
    const dy = by - ay;
    return dx * dx + dy * dy;
}

/** Deterministic iteration: unit ids sorted (ids are `u_<n>` so compare numerically by length then lexicographic). */
export function sortedIds(record: Record<string, unknown>): string[] {
    return Object.keys(record).sort((a, b) => (a.length - b.length) || (a < b ? -1 : a > b ? 1 : 0));
}
