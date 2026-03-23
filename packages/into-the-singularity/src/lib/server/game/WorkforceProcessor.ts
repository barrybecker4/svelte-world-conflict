/**
 * Handles workforce changes (hiring/firing, AI tiers) for weekly updates
 */

import type { GameState, Company } from '$lib/game/types';
import { CorporateCalculator } from '$lib/game/company/CorporateCalculator';
import { getEffectiveHumanSalary } from '$lib/game/company/formulas';
import { getAIMonthlyCost } from '$lib/game/constants';
import {
    WEEKS_PER_YEAR,
    getMaxHumanEmployeesPerCompany,
    MAX_WEEKLY_HUMAN_HIRE
} from '$lib/game/constants/gameConstants';
import { getCurrentGameYear } from './gameEndChecks';
import {
    calculateTotalHumanDemand,
    getHumanHiringSlotsForCompany,
    getLaborAvailableToGame
} from './workforce/laborAvailability';

/** Max multiplier for human labor scarcity (caps wage spike when demand >> supply). */
const HUMAN_LABOR_SCARCITY_CAP = 5;

/** Minimum weekly AI cost per unit (numeraire) so decayed costs do not explode headcount targets. */
const MIN_WEEKLY_AI_COST_PER_UNIT = 1e-9;

/** Fraction of gap closed per week toward target human headcount. */
const HUMAN_TARGET_DAMP = 0.35;

/** Fraction of gap closed per week toward target AI tier counts (assistants/workers). */
const AI_TARGET_DAMP = 0.35;

/** Slower convergence for manager/executive tiers to reduce 0↔large flips. */
const AI_TARGET_DAMP_LEADERSHIP = 0.25;

export interface AITierCounts {
    assistants: number;
    workers: number;
    managers: number;
    executives: number;
}

/**
 * Compute total human headcount demanded by all active companies (at current salary with scarcity=1)
 * and set macro.humanLaborScarcityMultiplier so wages rise when demand exceeds supply.
 * Call once per week before processWorkforceChanges for each company.
 */
export function computeAndSetHumanLaborScarcity(state: GameState): void {
    const laborAvailableToGame = getLaborAvailableToGame(state);
    if (laborAvailableToGame <= 0) {
        state.macro.humanLaborScarcityMultiplier = 1;
        return;
    }
    state.macro.humanLaborScarcityMultiplier = 1;
    const totalDemand = calculateTotalHumanDemand(state);
    const scarcity =
        totalDemand > laborAvailableToGame
            ? Math.min(HUMAN_LABOR_SCARCITY_CAP, totalDemand / laborAvailableToGame)
            : 1;
    state.macro.humanLaborScarcityMultiplier = scarcity;
}

/**
 * Process workforce changes (automatic based on AI payroll percentage)
 */
export function processWorkforceChanges(company: Company, state: GameState): void {
    const gameYear = getCurrentGameYear(state);
    const effectiveAnnualSalary = getEffectiveHumanSalary(company, state.macro);
    const weeklySalary = effectiveAnnualSalary / WEEKS_PER_YEAR;

    const availableForCompany = getHumanHiringSlotsForCompany(state, company);

    const aiPayrollPercent = company.weeklyBudget.aiPayrollPercent ?? 0;
    const payrollCategories = company.weeklyBudget.engineeringPercent + company.weeklyBudget.manufacturingPercent;
    const discretionary =
        company.weeklyBudgetRemaining !== undefined
            ? company.weeklyBudgetRemaining
            : CorporateCalculator.calculateSmoothedWeeklyDiscretionary(company, state.macro);
    const totalPayrollBudget = discretionary * (payrollCategories / 100);

    const humanPayrollBudget = totalPayrollBudget * (1 - aiPayrollPercent / 100);
    const aiPayrollBudget = totalPayrollBudget * (aiPayrollPercent / 100);

    const maxHumanPerCompany = getMaxHumanEmployeesPerCompany(state.macro.globalPopulation);
    let targetHumanCount = humanPayrollBudget > 0 ? Math.floor(humanPayrollBudget / weeklySalary) : 0;
    targetHumanCount = Math.min(targetHumanCount, availableForCompany, maxHumanPerCompany);

    const dampedHumanTarget = Math.round(
        company.humanEmployees + (targetHumanCount - company.humanEmployees) * HUMAN_TARGET_DAMP
    );
    const humanTargetThisWeek = Math.max(
        0,
        Math.min(dampedHumanTarget, availableForCompany, maxHumanPerCompany)
    );

    const effectiveAICost = CorporateCalculator.calculateEffectiveAICostPerHumanEquivalent(
        company,
        state.macro,
        gameYear
    );
    const weeklyAICost = (effectiveAICost * 12) / WEEKS_PER_YEAR; // Monthly to weekly
    const targetAIHumanEquivalent = aiPayrollBudget > 0 ? Math.floor(aiPayrollBudget / weeklyAICost) : 0;

    const availableForHiring = company.cash + Math.max(0, (company.creditLine ?? 0) - (company.creditUsed ?? 0));
    const targetAICounts = distributeAITiers(targetAIHumanEquivalent, gameYear, availableForHiring, state.macro);

    const dampedAICounts: AITierCounts = {
        assistants: Math.round(
            company.aiEmployees.assistants +
                (targetAICounts.assistants - company.aiEmployees.assistants) * AI_TARGET_DAMP
        ),
        workers: Math.round(
            company.aiEmployees.workers +
                (targetAICounts.workers - company.aiEmployees.workers) * AI_TARGET_DAMP
        ),
        managers: Math.round(
            company.aiEmployees.managers +
                (targetAICounts.managers - company.aiEmployees.managers) * AI_TARGET_DAMP_LEADERSHIP
        ),
        executives: Math.round(
            company.aiEmployees.executives +
                (targetAICounts.executives - company.aiEmployees.executives) * AI_TARGET_DAMP_LEADERSHIP
        )
    };

    const humanChange = humanTargetThisWeek - company.humanEmployees;
    let maxWeeklyChange = Math.max(1, Math.floor(company.humanEmployees * 0.15));
    if (humanChange > 0) {
        const gap = targetHumanCount - company.humanEmployees;
        const growthAllowance = Math.min(MAX_WEEKLY_HUMAN_HIRE, Math.max(1, Math.floor(gap * 0.15)));
        maxWeeklyChange = Math.max(maxWeeklyChange, growthAllowance);
    }
    const actualHumanChange = Math.max(-maxWeeklyChange, Math.min(maxWeeklyChange, humanChange));

    applyHumanEmployeeChanges(company, actualHumanChange, weeklySalary, state.macro);

    company.humanEmployees = Math.min(company.humanEmployees, maxHumanPerCompany);
    company.humanWorkforce.count = company.humanEmployees;

    const currentAICount =
        company.aiEmployees.workers +
        company.aiEmployees.assistants +
        company.aiEmployees.managers +
        company.aiEmployees.executives;
    const dampedTotalAICount =
        dampedAICounts.workers +
        dampedAICounts.assistants +
        dampedAICounts.managers +
        dampedAICounts.executives;
    const aiGap = Math.max(0, dampedTotalAICount - currentAICount);
    const maxAIChange = Math.max(
        Math.max(1, Math.floor(currentAICount * 0.15)),
        Math.min(50, Math.max(5, Math.floor(aiGap * 0.3)))
    );
    const aiChanges = {
        workers: clampChange(dampedAICounts.workers - company.aiEmployees.workers, maxAIChange),
        assistants: clampChange(dampedAICounts.assistants - company.aiEmployees.assistants, maxAIChange),
        managers: clampChange(dampedAICounts.managers - company.aiEmployees.managers, maxAIChange),
        executives: clampChange(dampedAICounts.executives - company.aiEmployees.executives, maxAIChange)
    };

    applyAIEmployeeChanges(company, aiChanges, gameYear, state.macro);

    company.humanWorkforce.averageSalary = getEffectiveHumanSalary(company, state.macro);
}

function clampChange(change: number, max: number): number {
    return Math.max(-max, Math.min(max, change));
}

function applyHumanEmployeeChanges(
    company: Company,
    actualChange: number,
    weeklySalary: number,
    macro: GameState['macro']
): void {
    if (actualChange === 0) return;

    const costNumeraire = actualChange * weeklySalary;
    if (actualChange > 0 && company.cash >= costNumeraire) {
        company.humanEmployees += actualChange;
        company.humanWorkforce.count = company.humanEmployees;
        company.cash -= costNumeraire;
        company.humanityMetrics.jobsCreatedNet += actualChange;
    } else if (actualChange < 0) {
        company.humanEmployees = Math.max(0, company.humanEmployees + actualChange);
        company.humanWorkforce.count = company.humanEmployees;
        company.humanityMetrics.jobsCreatedNet += actualChange;
        if (Math.abs(actualChange) > 10) {
            company.humanityMetrics.massLayoffs += Math.abs(actualChange);
        }
    }
}

function applyAIEmployeeChanges(
    company: Company,
    changes: AITierCounts,
    gameYear: number,
    macro: GameState['macro']
): void {
    let totalCostNumeraire =
        (changes.workers > 0 ? (changes.workers * getAIMonthlyCost('worker', gameYear)) / 4 : 0) +
        (changes.assistants > 0 ? (changes.assistants * getAIMonthlyCost('assistant', gameYear)) / 4 : 0) +
        (changes.managers > 0 ? (changes.managers * getAIMonthlyCost('manager', gameYear)) / 4 : 0) +
        (changes.executives > 0 ? (changes.executives * getAIMonthlyCost('executive', gameYear)) / 4 : 0);

    if (macro.monetaryStandard === 'bitcoin') {
        const btcPerDollar =
            (macro.btcPerDollarAtTransition ?? 0) > 0
                ? macro.btcPerDollarAtTransition!
                : macro.assetPrices?.bitcoin && macro.assetPrices.bitcoin > 0
                  ? 1 / macro.assetPrices.bitcoin
                  : 1;
        totalCostNumeraire *=
            btcPerDollar *
            Math.pow(1 - (macro.btcDeflationRate ?? 0), macro.yearsOnBtcStandard ?? 0);
    }

    const availableCash = company.cash + Math.max(0, (company.creditLine ?? 0) - (company.creditUsed ?? 0));
    if (totalCostNumeraire > availableCash && totalCostNumeraire > 0) return;

    company.aiEmployees.workers = Math.max(0, company.aiEmployees.workers + changes.workers);
    company.aiEmployees.assistants = Math.max(0, company.aiEmployees.assistants + changes.assistants);
    company.aiEmployees.managers = Math.max(0, company.aiEmployees.managers + changes.managers);
    company.aiEmployees.executives = Math.max(0, company.aiEmployees.executives + changes.executives);
    if (totalCostNumeraire > 0) {
        if (totalCostNumeraire <= company.cash) {
            company.cash -= totalCostNumeraire;
        } else {
            const loanNeeded = totalCostNumeraire - company.cash;
            company.cash = 0;
            company.creditUsed = (company.creditUsed ?? 0) + loanNeeded;
            company.totalDebt = (company.totalDebt ?? 0) + loanNeeded;
        }
    }
}

/** Tier shares of human-equivalents when multiple tiers available. Assistants and workers
 * are complementary (roles/privileges), not substitutes. */
const TIER_SHARES = {
    assistant: { base: 0.35, withManager: 0.3, withExecutive: 0.25 },
    worker: { base: 0.65, withManager: 0.55, withExecutive: 0.5 },
    manager: 0.15,
    executive: 0.1
};

function getAIMonthlyCostInNumeraire(tier: 'assistant' | 'worker' | 'manager' | 'executive', gameYear: number, macro: GameState['macro']): number {
    let cost = getAIMonthlyCost(tier, gameYear);
    if (macro.monetaryStandard === 'bitcoin') {
        const btcPerDollar =
            (macro.btcPerDollarAtTransition ?? 0) > 0
                ? macro.btcPerDollarAtTransition!
                : macro.assetPrices?.bitcoin && macro.assetPrices.bitcoin > 0
                  ? 1 / macro.assetPrices.bitcoin
                  : 1;
        cost *= btcPerDollar * Math.pow(1 - (macro.btcDeflationRate ?? 0), macro.yearsOnBtcStandard ?? 0);
    }
    return cost;
}

function weeklyAIUnitCostInNumeraire(
    tier: 'assistant' | 'worker' | 'manager' | 'executive',
    gameYear: number,
    macro: GameState['macro']
): number {
    return Math.max(
        MIN_WEEKLY_AI_COST_PER_UNIT,
        getAIMonthlyCostInNumeraire(tier, gameYear, macro) / 4
    );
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

    const workersAvailable = gameYear >= 2027;
    const assistantsAvailable = gameYear >= 2024;
    const managersAvailable = gameYear >= 2035;
    const executivesAvailable = gameYear >= 2037;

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
        result.workers = Math.max(
            0,
            Math.min(Math.floor(hiringCash / weeklyCost), Math.floor(workerEquiv / 1.0))
        );
        hiringCash -= result.workers * weeklyCost;
    }

    if (managerEquiv > 0) {
        const weeklyCost = weeklyAIUnitCostInNumeraire('manager', gameYear, macro);
        result.managers = Math.max(
            0,
            Math.min(Math.floor(hiringCash / weeklyCost), Math.floor(managerEquiv / 3.0))
        );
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
