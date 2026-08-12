import { WARFRONT_CONSTANTS } from '$lib/game/constants/gameConstants';
import { STRUCTURE_TYPES } from '$lib/game/constants/structureTypes';
import { UNIT_TYPES } from '$lib/game/constants/unitTypes';
import type { StructureState, UnitState, WarfrontState } from '$lib/game/entities/gameTypes';
import { ownedStructure, ownedUnits } from '$lib/game/actions/commands';
import { destroyStructure, destroyUnit } from '$lib/game/simulation/combat/damage';

function clamp01(n: number): number {
    return Math.min(1, Math.max(0, n));
}

function creditEconomy(state: WarfrontState, slotIndex: number, mass: number, energy: number): void {
    const economy = state.economies[slotIndex];
    if (!economy) return;
    if (mass > 0) economy.mass = Math.min(economy.massStorage, economy.mass + mass);
    if (energy > 0) economy.energy = Math.min(economy.energyStorage, economy.energy + energy);
}

/** Remaining build value fraction for a unit (full cost once produced, scaled by HP). */
export function unitDemolishValueFraction(unit: UnitState): number {
    const maxHp = UNIT_TYPES[unit.type].maxHp;
    return maxHp > 0 ? clamp01(unit.hp / maxHp) : 1;
}

/**
 * Remaining build value fraction for a structure.
 * Incomplete: tracks spent construction (buildProgress).
 * Complete: tracks remaining HP.
 */
export function structureDemolishValueFraction(structure: StructureState): number {
    const progress = clamp01(structure.buildProgress);
    if (progress < 1) return progress;
    const maxHp = STRUCTURE_TYPES[structure.type].maxHp;
    return maxHp > 0 ? clamp01(structure.hp / maxHp) : 1;
}

function refundForUnit(state: WarfrontState, unit: UnitState): void {
    const def = UNIT_TYPES[unit.type];
    const fraction = unitDemolishValueFraction(unit) * WARFRONT_CONSTANTS.DEMOLISH_REFUND_RATE;
    creditEconomy(state, unit.owner, def.massCost * fraction, def.energyCost * fraction);
}

function refundForStructure(state: WarfrontState, structure: StructureState): void {
    const def = STRUCTURE_TYPES[structure.type];
    const rate = WARFRONT_CONSTANTS.DEMOLISH_REFUND_RATE;
    const fraction = structureDemolishValueFraction(structure) * rate;
    let mass = def.massCost * fraction;
    let energy = def.energyCost * fraction;

    // Return partial factory production that was already drained.
    if (structure.production) {
        const unitDef = UNIT_TYPES[structure.production.unitType];
        const prodFrac = clamp01(structure.production.progress) * rate;
        mass += unitDef.massCost * prodFrac;
        energy += unitDef.energyCost * prodFrac;
    }

    creditEconomy(state, structure.owner, mass, energy);
}

/** Demolish owned units/structures (not HQ) and reclaim a fraction of remaining build value. */
export function applyDemolish(
    state: WarfrontState,
    slotIndex: number,
    unitIds: string[],
    structureIds: string[]
): void {
    for (const unit of ownedUnits(state, slotIndex, unitIds)) {
        refundForUnit(state, unit);
        destroyUnit(state, unit, slotIndex);
    }

    for (const structureId of structureIds) {
        const structure = ownedStructure(state, slotIndex, structureId);
        if (!structure || structure.type === 'hq') continue;
        refundForStructure(state, structure);
        destroyStructure(state, structure, slotIndex);
    }
}
