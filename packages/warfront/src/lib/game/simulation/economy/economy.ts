import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { EconomyState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { collectBuildPower } from '#lib/game/simulation/construction/constructionWork.js';
import { collectDrainRequests } from '#lib/game/simulation/economy/economyDrains.js';
import {
    accumulateIncome,
    ownedStructures,
    type IncomeTotals
} from '#lib/game/simulation/economy/economyIncome.js';
import type { DrainRequest } from '#lib/game/simulation/economy/factorySpawn.js';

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
