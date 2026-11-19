import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import {
    EXTRACTION_UPGRADE_MULTIPLIER,
    POWER_UPGRADE_MULTIPLIER
} from '#lib/game/constants/researchProjects.js';
import type { StructureState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { isStructureComplete, sortedIds } from '#lib/game/simulation/entityHelpers.js';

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
