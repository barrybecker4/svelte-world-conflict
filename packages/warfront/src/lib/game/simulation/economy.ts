import { WARFRONT_CONSTANTS } from '$lib/game/constants/gameConstants';
import { STRUCTURE_TYPES } from '$lib/game/constants/structureTypes';
import { UNIT_TYPES, type UnitTypeId } from '$lib/game/constants/unitTypes';
import {
    EXTRACTION_UPGRADE_MULTIPLIER,
    POWER_UPGRADE_MULTIPLIER,
    RESEARCH_PROJECTS
} from '$lib/game/constants/researchProjects';
import { getAiConfig } from '$lib/game/ai/aiDifficultyConfig';
import type { EconomyState, StructureState, UnitState, WarfrontState } from '$lib/game/entities/gameTypes';
import { isStructureComplete, nextEntityId, sortedIds } from '$lib/game/simulation/entityHelpers';
import { setUnitDestination } from '$lib/game/simulation/movement';
import { resolveRallyPoint } from '$lib/game/ui/rallyPoints';

interface DrainRequest {
    mass: number;
    energy: number;
    apply: (stall: number) => void;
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

    let massIncome = 0;
    let energyIncome = 0;
    let massStorage = 0;
    let energyStorage = 0;

    const structures: StructureState[] = [];
    for (const id of sortedIds(state.structures)) {
        const s = state.structures[id]!;
        if (s.owner !== slot) continue;
        structures.push(s);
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

    // AI difficulty handicap/boost.
    const player = state.players.find(p => p.slotIndex === slot);
    if (player?.isAI) {
        const multiplier = getAiConfig(player.difficulty ?? 'medium').incomeMultiplier;
        massIncome *= multiplier;
        energyIncome *= multiplier;
    }

    economy.massStorage = Math.max(WARFRONT_CONSTANTS.BASE_MASS_STORAGE, massStorage);
    economy.energyStorage = Math.max(WARFRONT_CONSTANTS.BASE_ENERGY_STORAGE, energyStorage);

    // Build-power contributions from engineers actively at a build/assist site.
    const buildPowerByTarget = new Map<string, number>();
    for (const id of sortedIds(state.units)) {
        const unit = state.units[id]!;
        if (unit.owner !== slot) continue;
        const order = unit.orders[0];
        if (!order || (order.kind !== 'build' && order.kind !== 'assist') || !order.targetId) continue;
        if (unit.path !== null) continue; // still traveling
        const target = state.structures[order.targetId];
        if (!target) continue;
        const power = UNIT_TYPES[unit.type].buildPower;
        if (power <= 0) continue;
        buildPowerByTarget.set(order.targetId, (buildPowerByTarget.get(order.targetId) ?? 0) + power);
    }

    const requests: DrainRequest[] = [];

    for (const s of structures) {
        const def = STRUCTURE_TYPES[s.type];

        if (!isStructureComplete(s)) {
            const power = buildPowerByTarget.get(s.id) ?? 0;
            if (power > 0) {
                const rate = (power * dtSec) / def.buildTimeSec;
                requests.push({
                    mass: def.massCost * rate,
                    energy: def.energyCost * rate,
                    apply: stall => {
                        s.buildProgress = Math.min(1, s.buildProgress + rate * stall);
                        s.hp = Math.min(def.maxHp, s.hp + def.maxHp * rate * stall);
                        if (s.buildProgress >= 1) s.hp = Math.max(s.hp, def.maxHp * 0.5);
                    }
                });
            }
            continue;
        }

        if (def.energyUpkeep > 0) {
            requests.push({ mass: 0, energy: def.energyUpkeep * dtSec, apply: () => {} });
        }

        if (def.isFactory) {
            queueFactoryWork(state, s, requests, buildPowerByTarget.get(s.id) ?? 0, dtSec, slot);
        }

        if (def.researchRate > 0 && s.researchProjectId) {
            const projectId = s.researchProjectId;
            if (unlocked.has(projectId)) {
                s.researchProjectId = null;
            } else {
                const project = RESEARCH_PROJECTS[projectId];
                const pointsPerSec = def.researchRate;
                requests.push({
                    mass: 0,
                    energy: 0,
                    apply: stall => {
                        const current = research.progress[projectId] ?? 0;
                        const next = current + ((pointsPerSec * dtSec) / project.cost) * stall;
                        if (next >= 1) {
                            research.unlocked.push(projectId);
                            delete research.progress[projectId];
                            clearCompletedProject(state, slot, projectId);
                        } else {
                            research.progress[projectId] = next;
                        }
                    }
                });
            }
        }
    }

    let requestedMass = 0;
    let requestedEnergy = 0;
    for (const r of requests) {
        requestedMass += r.mass;
        requestedEnergy += r.energy;
    }

    const availableMass = economy.mass + massIncome * dtSec;
    const availableEnergy = economy.energy + energyIncome * dtSec;
    const massFactor = requestedMass > 0 ? Math.min(1, availableMass / requestedMass) : 1;
    const energyFactor = requestedEnergy > 0 ? Math.min(1, availableEnergy / requestedEnergy) : 1;
    const stall = Math.min(massFactor, energyFactor);

    for (const r of requests) {
        r.apply(stall);
    }

    economy.mass = Math.min(economy.massStorage, availableMass - requestedMass * stall);
    economy.energy = Math.min(economy.energyStorage, availableEnergy - requestedEnergy * stall);
    economy.massIncome = massIncome;
    economy.energyIncome = energyIncome;
    economy.massDrain = requestedMass / dtSec;
    economy.energyDrain = requestedEnergy / dtSec;
    economy.stallFactor = stall;
}

function queueFactoryWork(
    state: WarfrontState,
    factory: StructureState,
    requests: DrainRequest[],
    assistPower: number,
    dtSec: number,
    slot: number
): void {
    if (!factory.production) {
        const queued = factory.buildQueue[0] ?? null;
        const nextType = queued ?? factory.autoBuild;
        if (nextType) {
            if (isAtUnitCap(state, slot)) return;
            if (queued) factory.buildQueue.shift();
            factory.production = { unitType: nextType, progress: 0 };
        }
    }

    const production = factory.production;
    if (!production) return;

    const def = UNIT_TYPES[production.unitType];
    const power = 1 + assistPower;
    const rate = (power * dtSec) / def.buildTimeSec;
    requests.push({
        mass: def.massCost * rate,
        energy: def.energyCost * rate,
        apply: stall => {
            production.progress += rate * stall;
            if (production.progress >= 1) {
                factory.production = null;
                if (!isAtUnitCap(state, slot)) {
                    spawnUnitFromFactory(state, factory, production.unitType);
                }
            }
        }
    });
}

export function isAtUnitCap(state: WarfrontState, slot: number): boolean {
    const cap = state.gameplaySettings.unitCap;
    let count = 0;
    for (const id of Object.keys(state.units)) {
        if (state.units[id]!.owner === slot) count++;
    }
    return count >= cap;
}

function spawnUnitFromFactory(state: WarfrontState, factory: StructureState, unitType: UnitTypeId): void {
    const def = UNIT_TYPES[unitType];
    const structDef = STRUCTURE_TYPES[factory.type];
    const rally = resolveRallyPoint(factory);
    const angle = Math.atan2(rally.y - factory.y, rally.x - factory.x);
    const spawnDist = structDef.radius + def.radius + 6;

    const unit: UnitState = {
        id: nextEntityId(state, 'u'),
        owner: factory.owner,
        type: unitType,
        x: factory.x + Math.cos(angle) * spawnDist,
        y: factory.y + Math.sin(angle) * spawnDist,
        heading: angle,
        hp: def.maxHp,
        path: null,
        orders: [],
        targetId: null,
        fireCooldown: 0,
        scanCooldown: 0
    };
    state.units[unit.id] = unit;

    const player = state.players.find(p => p.slotIndex === factory.owner);
    if (player) player.unitsBuilt++;

    if (factory.rallyX !== null && factory.rallyY !== null) {
        unit.orders.push({ kind: 'attackMove', x: factory.rallyX, y: factory.rallyY });
        setUnitDestination(state, unit, factory.rallyX, factory.rallyY);
    }
}

/** When a project completes, idle every plant that was researching it. */
function clearCompletedProject(state: WarfrontState, slot: number, projectId: string): void {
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
