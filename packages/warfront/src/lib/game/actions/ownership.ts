import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import { hasResearch } from '#lib/game/constants/researchEligibility.js';
import { UNIT_TYPES, type UnitTypeId } from '#lib/game/constants/unitTypes.js';
import type { StructureState, UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';

export function isPlaying(state: WarfrontState): boolean {
    return state.phase === 'playing';
}

export function ownedUnits(state: WarfrontState, slotIndex: number, unitIds: string[]): UnitState[] {
    if (!isPlaying(state)) return [];
    const units: UnitState[] = [];
    for (const id of unitIds) {
        const unit = state.units[id];
        if (unit && unit.owner === slotIndex) units.push(unit);
    }
    return units;
}

export function ownedStructure(
    state: WarfrontState,
    slotIndex: number,
    structureId: string
): StructureState | null {
    if (!isPlaying(state)) return null;
    const structure = state.structures[structureId];
    if (!structure || structure.owner !== slotIndex) return null;
    return structure;
}

export function canProduce(
    state: WarfrontState,
    structure: StructureState,
    slotIndex: number,
    unitType: UnitTypeId
): boolean {
    const def = UNIT_TYPES[unitType];
    if (!def) return false;
    const structDef = STRUCTURE_TYPES[structure.type];
    if (!structDef.isFactory) return false;
    // The HQ is a fallback factory: engineers only.
    if (structure.type === 'hq' && unitType !== 'engineer') return false;
    if (
        def.requiresResearch &&
        !hasResearch(state.research[slotIndex]?.unlocked ?? [], def.requiresResearch)
    ) {
        return false;
    }
    return true;
}
