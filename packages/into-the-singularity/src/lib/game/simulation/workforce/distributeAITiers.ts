import type { GameState } from '#lib/game/types.js';
import { AI_TIERS, getAIMonthlyCost } from '#lib/game/constants/index.js';
import { applyBitcoinStandardToNominalAmount } from './bitcoinNumeraireMultiplier';

/** Minimum weekly AI cost per unit (numeraire) so decayed costs do not explode headcount targets. */
const MIN_WEEKLY_AI_COST_PER_UNIT = 1e-9;

export interface AITierCounts {
    assistants: number;
    workers: number;
    managers: number;
    executives: number;
}

/** Tier shares of human-equivalents when multiple tiers available. Assistants and workers
 * are complementary (roles/privileges), not substitutes. */
const TIER_SHARES = {
    assistant: { base: 0.35, withManager: 0.3, withExecutive: 0.25 },
    worker: { base: 0.65, withManager: 0.55, withExecutive: 0.5 },
    manager: 0.15,
    executive: 0.1
};

function getAIMonthlyCostInNumeraire(
    tier: 'assistant' | 'worker' | 'manager' | 'executive',
    gameYear: number,
    macro: GameState['macro']
): number {
    const base = getAIMonthlyCost(tier, gameYear);
    return applyBitcoinStandardToNominalAmount(macro, base);
}

function weeklyAIUnitCostInNumeraire(
    tier: 'assistant' | 'worker' | 'manager' | 'executive',
    gameYear: number,
    macro: GameState['macro']
): number {
    return Math.max(MIN_WEEKLY_AI_COST_PER_UNIT, getAIMonthlyCostInNumeraire(tier, gameYear, macro) / 4);
}

/**
 * Distribute AI human-equivalents across tiers. Assistants and workers are complementary
 * (roles/privileges), not substitutes: assistants support both humans and workers.
 */
export function distributeAITiers(
    totalHumanEquivalent: number,
    gameYear: number,
    availableCash: number,
    macro: GameState['macro']
): AITierCounts {
    const result: AITierCounts = { assistants: 0, workers: 0, managers: 0, executives: 0 };
    if (totalHumanEquivalent <= 0) return result;

    let hiringCash = Math.max(0, availableCash);

    const workersAvailable = gameYear >= AI_TIERS.worker.availableFrom;
    const assistantsAvailable = gameYear >= AI_TIERS.assistant.availableFrom;
    const managersAvailable = gameYear >= AI_TIERS.manager.availableFrom;
    const executivesAvailable = gameYear >= AI_TIERS.executive.availableFrom;

    let assistantEquiv: number;
    let workerEquiv: number;
    let managerEquiv: number;
    let executiveEquiv: number;

    if (assistantsAvailable && !workersAvailable) {
        assistantEquiv = totalHumanEquivalent;
        workerEquiv = managerEquiv = executiveEquiv = 0;
    } else if (workersAvailable && !assistantsAvailable) {
        workerEquiv = totalHumanEquivalent;
        assistantEquiv = managerEquiv = executiveEquiv = 0;
    } else if (workersAvailable && assistantsAvailable) {
        const asstShare = executivesAvailable
            ? TIER_SHARES.assistant.withExecutive
            : managersAvailable
              ? TIER_SHARES.assistant.withManager
              : TIER_SHARES.assistant.base;
        const workerShare = executivesAvailable
            ? TIER_SHARES.worker.withExecutive
            : managersAvailable
              ? TIER_SHARES.worker.withManager
              : TIER_SHARES.worker.base;
        assistantEquiv = totalHumanEquivalent * asstShare;
        workerEquiv = totalHumanEquivalent * workerShare;
        managerEquiv = managersAvailable ? totalHumanEquivalent * TIER_SHARES.manager : 0;
        executiveEquiv = executivesAvailable ? totalHumanEquivalent * TIER_SHARES.executive : 0;
    } else {
        return result;
    }

    if (assistantEquiv > 0) {
        const weeklyCost = weeklyAIUnitCostInNumeraire('assistant', gameYear, macro);
        result.assistants = Math.max(
            0,
            Math.min(Math.floor(hiringCash / weeklyCost), Math.floor(assistantEquiv / 0.5))
        );
        hiringCash -= result.assistants * weeklyCost;
    }

    if (workerEquiv > 0) {
        const weeklyCost = weeklyAIUnitCostInNumeraire('worker', gameYear, macro);
        result.workers = Math.max(0, Math.min(Math.floor(hiringCash / weeklyCost), Math.floor(workerEquiv / 1.0)));
        hiringCash -= result.workers * weeklyCost;
    }

    if (managerEquiv > 0) {
        const weeklyCost = weeklyAIUnitCostInNumeraire('manager', gameYear, macro);
        result.managers = Math.max(0, Math.min(Math.floor(hiringCash / weeklyCost), Math.floor(managerEquiv / 3.0)));
        hiringCash -= result.managers * weeklyCost;
    }

    if (executiveEquiv > 0) {
        const weeklyCost = weeklyAIUnitCostInNumeraire('executive', gameYear, macro);
        result.executives = Math.max(
            0,
            Math.min(Math.floor(hiringCash / weeklyCost), Math.floor(executiveEquiv / 10.0))
        );
    }

    result.assistants = Math.max(0, result.assistants);
    result.workers = Math.max(0, result.workers);
    result.managers = Math.max(0, result.managers);
    result.executives = Math.max(0, result.executives);

    return result;
}
