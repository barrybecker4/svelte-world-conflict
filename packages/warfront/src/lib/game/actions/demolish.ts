import { WARFRONT_CONSTANTS } from '$lib/game/constants/gameConstants';
import { STRUCTURE_TYPES } from '$lib/game/constants/structureTypes';
import { UNIT_TYPES } from '$lib/game/constants/unitTypes';
import type { FactoryProduction, StructureState, UnitState, WarfrontState } from '$lib/game/entities/gameTypes';
import { ownedStructure, ownedUnits } from '$lib/game/actions/ownership';
import {
    effectiveStructureMaxHp,
    effectiveUnitMaxHp
} from '$lib/game/research/researchEffects';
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

function ownerUnlocked(state: WarfrontState, owner: number): readonly string[] {
    return state.research[owner]?.unlocked ?? [];
}

/** Remaining build value fraction for a unit (full cost once produced, scaled by HP). */
export function unitDemolishValueFraction(state: WarfrontState, unit: UnitState): number {
    const maxHp = effectiveUnitMaxHp(unit.type, ownerUnlocked(state, unit.owner));
    return maxHp > 0 ? clamp01(unit.hp / maxHp) : 1;
}

/**
 * Remaining build value fraction for a structure.
 * Incomplete: tracks spent construction (buildProgress).
 * Complete: tracks remaining HP.
 */
export function structureDemolishValueFraction(
    state: WarfrontState,
    structure: StructureState
): number {
    const progress = clamp01(structure.buildProgress);
    if (progress < 1) return progress;
    const maxHp = effectiveStructureMaxHp(structure.type, ownerUnlocked(state, structure.owner));
    return maxHp > 0 ? clamp01(structure.hp / maxHp) : 1;
}

function productionRefundAmounts(production: FactoryProduction): { mass: number; energy: number } {
    const unitDef = UNIT_TYPES[production.unitType];
    const prodFrac = clamp01(production.progress) * WARFRONT_CONSTANTS.DEMOLISH_REFUND_RATE;
    return {
        mass: unitDef.massCost * prodFrac,
        energy: unitDef.energyCost * prodFrac
    };
}

/** Refund partial factory production that was already drained. */
export function refundProduction(
    state: WarfrontState,
    slotIndex: number,
    production: FactoryProduction | null
): void {
    if (!production) return;
    const { mass, energy } = productionRefundAmounts(production);
    creditEconomy(state, slotIndex, mass, energy);
}

function refundForUnit(state: WarfrontState, unit: UnitState): void {
    const def = UNIT_TYPES[unit.type];
    const fraction = unitDemolishValueFraction(state, unit) * WARFRONT_CONSTANTS.DEMOLISH_REFUND_RATE;
    creditEconomy(state, unit.owner, def.massCost * fraction, def.energyCost * fraction);
}

function refundForStructure(state: WarfrontState, structure: StructureState): void {
    const def = STRUCTURE_TYPES[structure.type];
    const rate = WARFRONT_CONSTANTS.DEMOLISH_REFUND_RATE;
    const fraction = structureDemolishValueFraction(state, structure) * rate;
    let mass = def.massCost * fraction;
    let energy = def.energyCost * fraction;

    if (structure.production) {
        const prod = productionRefundAmounts(structure.production);
        mass += prod.mass;
        energy += prod.energy;
    }

    creditEconomy(state, structure.owner, mass, energy);
}

/** Clear factory queue and refund any in-progress production. */
export function applyClearQueue(
    state: WarfrontState,
    slotIndex: number,
    structureId: string
): void {
    const structure = ownedStructure(state, slotIndex, structureId);
    if (!structure) return;
    refundProduction(state, slotIndex, structure.production);
    structure.buildQueue = [];
    structure.production = null;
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
