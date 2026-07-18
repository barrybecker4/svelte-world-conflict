import { STRUCTURE_TYPES, type StructureTypeId } from '$lib/game/constants/structureTypes';
import { UNIT_TYPES, type UnitTypeId } from '$lib/game/constants/unitTypes';
import type { StructureState, WarfrontState } from '$lib/game/entities/gameTypes';

export interface SelectionSummary {
    unitCounts: Array<{ type: UnitTypeId; name: string; count: number }>;
    unitIds: string[];
    engineerIds: string[];
    /** Single selected structure, when exactly one is selected. */
    structure: StructureState | null;
    structureName: string | null;
}

export function summarizeSelection(state: WarfrontState, ids: Set<string>): SelectionSummary {
    const counts = new Map<UnitTypeId, number>();
    const unitIds: string[] = [];
    const engineerIds: string[] = [];
    const structures: StructureState[] = [];

    for (const id of ids) {
        const unit = state.units[id];
        if (unit) {
            unitIds.push(id);
            counts.set(unit.type, (counts.get(unit.type) ?? 0) + 1);
            if (UNIT_TYPES[unit.type].buildPower > 0) engineerIds.push(id);
            continue;
        }
        const structure = state.structures[id];
        if (structure) structures.push(structure);
    }

    const structure = unitIds.length === 0 && structures.length === 1 ? structures[0]! : null;
    return {
        unitCounts: [...counts.entries()].map(([type, count]) => ({ type, name: UNIT_TYPES[type].name, count })),
        unitIds,
        engineerIds,
        structure,
        structureName: structure ? STRUCTURE_TYPES[structure.type].name : null
    };
}

export function countAlivePlayers(state: WarfrontState): number {
    return state.players.filter(p => !p.eliminated).length;
}

export function structureTypeName(type: StructureTypeId): string {
    return STRUCTURE_TYPES[type].name;
}
