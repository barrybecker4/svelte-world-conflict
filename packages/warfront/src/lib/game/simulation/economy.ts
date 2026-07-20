import { WARFRONT_CONSTANTS } from '$lib/game/constants/gameConstants';
import { STRUCTURE_TYPES } from '$lib/game/constants/structureTypes';
import {
    EXTRACTION_UPGRADE_MULTIPLIER,
    POWER_UPGRADE_MULTIPLIER,
    canContinueResearch,
    RESEARCH_PROJECTS,
    type ResearchProjectId
} from '$lib/game/constants/researchProjects';
import { effectiveUnitStats } from '$lib/game/research/researchEffects';
import { applyResearchHpTopUp } from '$lib/game/research/applyResearchHpTopUp';
import { getAiConfig } from '$lib/game/ai/aiDifficultyConfig';
import type { EconomyState, StructureState, WarfrontState } from '$lib/game/entities/gameTypes';
import { initializeShieldPool } from '$lib/game/simulation/damage';
import { isStructureComplete, sortedIds } from '$lib/game/simulation/entityHelpers';
import { queueFactoryWork, type DrainRequest } from '$lib/game/simulation/factorySpawn';

interface IncomeTotals {
    massIncome: number;
    energyIncome: number;
    massStorage: number;
    energyStorage: number;
}

/**
 * Streaming economy pass for one tick:
 * income accrues, then all construction/production/research drains are summed
 * and scaled by a proportional stall factor when income + stockpile cannot cover them.
 */
export function runEconomy(state: WarfrontState, dtSec: number): void {
    for (const player of state.players) {
        if (player.eliminated) continue;
        runPlayerEconomy(state, player.slotIndex, dtSec);
    }
}

function runPlayerEconomy(state: WarfrontState, slot: number, dtSec: number): void {
    const economy = state.economies[slot]!;
    const research = state.research[slot]!;
    const unlocked = new Set(research.unlocked);

    const structures = ownedStructures(state, slot);
    const income = accumulateIncome(structures, unlocked);
    applyAiIncomeMultiplier(state, slot, income);

    economy.massStorage = Math.max(WARFRONT_CONSTANTS.BASE_MASS_STORAGE, income.massStorage);
    economy.energyStorage = Math.max(WARFRONT_CONSTANTS.BASE_ENERGY_STORAGE, income.energyStorage);

    const buildPowerByTarget = collectBuildPower(state, slot);
    const requests = collectDrainRequests(state, structures, buildPowerByTarget, unlocked, research, dtSec, slot);

    const { stall, availableMass, availableEnergy, requestedMass, requestedEnergy } = computeStall(
        economy,
        income,
        requests,
        dtSec
    );

    for (const r of requests) {
        r.apply(stall);
    }

    economy.mass = Math.min(economy.massStorage, availableMass - requestedMass * stall);
    economy.energy = Math.min(economy.energyStorage, availableEnergy - requestedEnergy * stall);
    economy.massIncome = income.massIncome;
    economy.energyIncome = income.energyIncome;
    economy.massDrain = requestedMass / dtSec;
    economy.energyDrain = requestedEnergy / dtSec;
    economy.stallFactor = stall;
}

function ownedStructures(state: WarfrontState, slot: number): StructureState[] {
    const structures: StructureState[] = [];
    for (const id of sortedIds(state.structures)) {
        const s = state.structures[id]!;
        if (s.owner === slot) structures.push(s);
    }
    return structures;
}

function accumulateIncome(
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

function applyAiIncomeMultiplier(state: WarfrontState, slot: number, income: IncomeTotals): void {
    const player = state.players.find(p => p.slotIndex === slot);
    if (!player?.isAI) return;
    const multiplier = getAiConfig(player.difficulty ?? 'medium').incomeMultiplier;
    income.massIncome *= multiplier;
    income.energyIncome *= multiplier;
}

function collectBuildPower(state: WarfrontState, slot: number): Map<string, number> {
    const buildPowerByTarget = new Map<string, number>();
    for (const id of sortedIds(state.units)) {
        const unit = state.units[id]!;
        if (unit.owner !== slot) continue;
        const order = unit.orders[0];
        if (!order || (order.kind !== 'build' && order.kind !== 'assist') || !order.targetId) continue;
        if (unit.path !== null) continue;
        const target = state.structures[order.targetId];
        if (!target) continue;
        const power = effectiveUnitStats(unit.type, state.research[unit.owner]?.unlocked ?? []).buildPower;
        if (power <= 0) continue;
        buildPowerByTarget.set(order.targetId, (buildPowerByTarget.get(order.targetId) ?? 0) + power);
    }
    return buildPowerByTarget;
}

function collectDrainRequests(
    state: WarfrontState,
    structures: StructureState[],
    buildPowerByTarget: Map<string, number>,
    unlocked: ReadonlySet<string>,
    research: WarfrontState['research'][number],
    dtSec: number,
    slot: number
): DrainRequest[] {
    const requests: DrainRequest[] = [];
    for (const s of structures) {
        const def = STRUCTURE_TYPES[s.type];

        if (!isStructureComplete(s)) {
            pushConstructionDrain(state, s, def, buildPowerByTarget.get(s.id) ?? 0, dtSec, requests);
            continue;
        }

        if (def.energyUpkeep > 0) {
            requests.push({ mass: 0, energy: def.energyUpkeep * dtSec, apply: () => {} });
        }

        if (def.isFactory) {
            queueFactoryWork(state, s, requests, buildPowerByTarget.get(s.id) ?? 0, dtSec, slot);
        }

        if (def.researchRate > 0 && s.researchProjectId) {
            pushResearchDrain(state, s, def.researchRate, unlocked, research, dtSec, slot, requests);
        }
    }
    return requests;
}

function pushConstructionDrain(
    state: WarfrontState,
    s: StructureState,
    def: (typeof STRUCTURE_TYPES)[StructureState['type']],
    power: number,
    dtSec: number,
    requests: DrainRequest[]
): void {
    if (power <= 0) return;
    const rate = (power * dtSec) / def.buildTimeSec;
    requests.push({
        mass: def.massCost * rate,
        energy: def.energyCost * rate,
        apply: stall => {
            const before = s.buildProgress;
            s.buildProgress = Math.min(1, s.buildProgress + rate * stall);
            s.hp = Math.min(def.maxHp, s.hp + def.maxHp * rate * stall);
            if (s.buildProgress >= 1) {
                s.hp = Math.max(s.hp, def.maxHp * 0.5);
                if (before < 1) {
                    const owner = state.players.find(p => p.slotIndex === s.owner);
                    if (owner) owner.structuresBuilt++;
                    if (s.type === 'shieldGenerator') {
                        initializeShieldPool(s);
                    }
                }
            }
        }
    });
}

function pushResearchDrain(
    state: WarfrontState,
    s: StructureState,
    researchRate: number,
    unlocked: ReadonlySet<string>,
    research: WarfrontState['research'][number],
    dtSec: number,
    slot: number,
    requests: DrainRequest[]
): void {
    const projectId = s.researchProjectId!;
    if (unlocked.has(projectId)) {
        s.researchProjectId = null;
        return;
    }
    if (!canContinueResearch(unlocked, projectId)) {
        s.researchProjectId = null;
        return;
    }
    const project = RESEARCH_PROJECTS[projectId];
    requests.push({
        mass: 0,
        energy: 0,
        apply: stall => {
            const current = research.progress[projectId] ?? 0;
            const next = current + ((researchRate * dtSec) / project.cost) * stall;
            if (next >= 1) {
                const before = [...research.unlocked];
                research.unlocked.push(projectId);
                delete research.progress[projectId];
                clearCompletedProject(state, slot, projectId);
                applyResearchHpTopUp(state, slot, projectId, before);
            } else {
                research.progress[projectId] = next;
            }
        }
    });
}

function computeStall(
    economy: EconomyState,
    income: IncomeTotals,
    requests: DrainRequest[],
    dtSec: number
): {
    stall: number;
    availableMass: number;
    availableEnergy: number;
    requestedMass: number;
    requestedEnergy: number;
} {
    let requestedMass = 0;
    let requestedEnergy = 0;
    for (const r of requests) {
        requestedMass += r.mass;
        requestedEnergy += r.energy;
    }
    const availableMass = economy.mass + income.massIncome * dtSec;
    const availableEnergy = economy.energy + income.energyIncome * dtSec;
    const massFactor = requestedMass > 0 ? Math.min(1, availableMass / requestedMass) : 1;
    const energyFactor = requestedEnergy > 0 ? Math.min(1, availableEnergy / requestedEnergy) : 1;
    return {
        stall: Math.min(massFactor, energyFactor),
        availableMass,
        availableEnergy,
        requestedMass,
        requestedEnergy
    };
}

/** When a project completes, idle every plant that was researching it. */
function clearCompletedProject(state: WarfrontState, slot: number, projectId: ResearchProjectId): void {
    for (const id of Object.keys(state.structures)) {
        const s = state.structures[id]!;
        if (s.owner === slot && s.researchProjectId === projectId) {
            s.researchProjectId = null;
        }
    }
}

export function createInitialEconomy(): EconomyState {
    return {
        mass: WARFRONT_CONSTANTS.STARTING_MASS,
        energy: WARFRONT_CONSTANTS.STARTING_ENERGY,
        massStorage: WARFRONT_CONSTANTS.BASE_MASS_STORAGE,
        energyStorage: WARFRONT_CONSTANTS.BASE_ENERGY_STORAGE,
        massIncome: 0,
        energyIncome: 0,
        massDrain: 0,
        energyDrain: 0,
        stallFactor: 1
    };
}

export { isAtUnitCap } from '$lib/game/simulation/factorySpawn';
