import { STRUCTURE_TYPES } from '$lib/game/constants/structureTypes';
import {
    EXTRACTION_UPGRADE_MULTIPLIER,
    POWER_UPGRADE_MULTIPLIER
} from '$lib/game/constants/researchProjects';
import { effectiveUnitStats } from '$lib/game/research/researchEffects';
import type { StructureState, WarfrontState } from '$lib/game/entities/gameTypes';
import { isBuilderOnSite } from '$lib/game/simulation/units/buildSite';
import { isStructureComplete, sortedIds } from '$lib/game/simulation/entityHelpers';
import { areAllied } from '$lib/game/teams/teams';

export interface IncomeTotals {
    massIncome: number;
    energyIncome: number;
    massStorage: number;
    energyStorage: number;
}

export function ownedStructures(state: WarfrontState, slot: number): StructureState[] {
    const structures: StructureState[] = [];
    for (const id of sortedIds(state.structures)) {
        const s = state.structures[id]!;
        if (s.owner === slot) structures.push(s);
    }
    return structures;
}

export function accumulateIncome(
    structures: StructureState[],
    unlocked: ReadonlySet<string>
): IncomeTotals {
    let massIncome = 0;
    let energyIncome = 0;
    let massStorage = 0;
    let energyStorage = 0;
    for (const s of structures) {
        if (!isStructureComplete(s)) continue;
        const def = STRUCTURE_TYPES[s.type];
        let mi = def.massIncome;
        let ei = def.energyIncome;
        if (s.type === 'extractor' && unlocked.has('improvedExtraction')) mi *= EXTRACTION_UPGRADE_MULTIPLIER;
        if (s.type === 'powerPlant' && unlocked.has('efficientPower')) ei *= POWER_UPGRADE_MULTIPLIER;
        massIncome += mi;
        energyIncome += ei;
        massStorage += def.massStorage;
        energyStorage += def.energyStorage;
    }
    return { massIncome, energyIncome, massStorage, energyStorage };
}

export function collectBuildPower(state: WarfrontState, slot: number): Map<string, number> {
    const buildPowerByTarget = new Map<string, number>();
    for (const id of sortedIds(state.units)) {
        const unit = state.units[id]!;
        // Ally engineers can contribute; the structure/unit owner pays.
        if (!areAllied(state, unit.owner, slot)) continue;
        const order = unit.orders[0];
        if (!order || (order.kind !== 'build' && order.kind !== 'assist') || !order.targetId) continue;
        if (unit.path !== null) continue;
        const target = state.structures[order.targetId] ?? state.units[order.targetId];
        if (!target || target.owner !== slot || !isBuilderOnSite(unit, target)) continue;
        if ('orders' in target && target.id === unit.id) continue;
        const power = effectiveUnitStats(unit.type, state.research[unit.owner]?.unlocked ?? []).buildPower;
        if (power <= 0) continue;
        buildPowerByTarget.set(order.targetId, (buildPowerByTarget.get(order.targetId) ?? 0) + power);
    }
    return buildPowerByTarget;
}
