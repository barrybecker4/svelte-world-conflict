/**
 * Handles workforce changes (hiring/firing, AI tiers) for weekly updates
 */

import type { GameState, Company } from '#lib/game/types.js';
import { CorporateCalculator } from '#lib/game/company/CorporateCalculator.js';
import { getEffectiveHumanSalary } from '#lib/game/company/formulas.js';
import { getAIMonthlyCost } from '#lib/game/constants/index.js';
import {
    WEEKS_PER_YEAR,
    getMaxHumanEmployeesPerCompany,
    MAX_WEEKLY_HUMAN_HIRE
} from '#lib/game/constants/gameConstants.js';
import { getCurrentGameYear } from '#lib/game/lifecycle/gameEndChecks.js';
import {
    calculateTotalHumanDemand,
    getHumanHiringSlotsForCompany,
    getLaborAvailableToGame
} from '../workforce/laborAvailability';
import { applyBitcoinStandardToNominalAmount } from '../workforce/bitcoinNumeraireMultiplier';
import { distributeAITiers, type AITierCounts } from '../workforce/distributeAITiers';
import { normalizeCompanyMoneyFields } from '#lib/game/utils/moneyRounding.js';
import { getCashStressLevel, type CashStressLevel } from '#lib/game/ai/shared/cashStress.js';

export type { AITierCounts };
export { distributeAITiers };

/** Max multiplier for human labor scarcity (caps wage spike when demand >> supply). */
const HUMAN_LABOR_SCARCITY_CAP = 5;

/** Fraction of gap closed per week toward target human headcount. */
const HUMAN_TARGET_DAMP = 0.35;

/** Faster convergence when the company is burning cash so layoffs catch up to targets. */
const HUMAN_TARGET_DAMP_STRESSED = 0.7;

/** Fraction of gap closed per week toward target AI tier counts (assistants/workers). */
const AI_TARGET_DAMP = 0.35;

/** Slower convergence for manager/executive tiers to reduce 0↔large flips. */
const AI_TARGET_DAMP_LEADERSHIP = 0.25;
const EARLY_GAME_LAYOFF_ANNUAL_CAP = 0.1;
const EARLY_GAME_LAYOFF_WEEKLY_CAP = EARLY_GAME_LAYOFF_ANNUAL_CAP / WEEKS_PER_YEAR;
const EARLY_GAME_LAYOFF_YEARS = 3;

/** Baseline weekly shrink cap as a fraction of current headcount. */
const WEEKLY_SHRINK_FRACTION = 0.15;
/** Stressed weekly shrink cap: allows faster right-sizing when cash is tight. */
const WEEKLY_SHRINK_FRACTION_STRESSED = 0.4;

function isStressRelaxed(level: CashStressLevel): boolean {
    return level === 'severe' || level === 'critical';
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
        totalDemand > laborAvailableToGame ? Math.min(HUMAN_LABOR_SCARCITY_CAP, totalDemand / laborAvailableToGame) : 1;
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
    const stressLevel = getCashStressLevel(company, state.macro);
    const stressRelaxed = isStressRelaxed(stressLevel);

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

    const humanDamp = stressRelaxed ? HUMAN_TARGET_DAMP_STRESSED : HUMAN_TARGET_DAMP;
    const dampedHumanTarget = Math.round(
        company.humanEmployees + (targetHumanCount - company.humanEmployees) * humanDamp
    );
    const humanTargetThisWeek = Math.max(0, Math.min(dampedHumanTarget, availableForCompany, maxHumanPerCompany));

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
            company.aiEmployees.workers + (targetAICounts.workers - company.aiEmployees.workers) * AI_TARGET_DAMP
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
    const shrinkFraction = humanChange < 0 && stressRelaxed ? WEEKLY_SHRINK_FRACTION_STRESSED : WEEKLY_SHRINK_FRACTION;
    let maxWeeklyChange = Math.max(1, Math.floor(company.humanEmployees * shrinkFraction));
    if (humanChange > 0) {
        const gap = targetHumanCount - company.humanEmployees;
        const growthAllowance = Math.min(MAX_WEEKLY_HUMAN_HIRE, Math.max(1, Math.floor(gap * 0.15)));
        maxWeeklyChange = Math.max(maxWeeklyChange, growthAllowance);
    }
    const actualHumanChange = Math.max(-maxWeeklyChange, Math.min(maxWeeklyChange, humanChange));
    const limitedHumanChange = applyEarlyGameLayoffCap(company, state, actualHumanChange, stressLevel);

    applyHumanEmployeeChanges(company, limitedHumanChange, weeklySalary, state.macro);

    company.humanEmployees = Math.min(company.humanEmployees, maxHumanPerCompany);
    company.humanWorkforce.count = company.humanEmployees;

    const currentAICount =
        company.aiEmployees.workers +
        company.aiEmployees.assistants +
        company.aiEmployees.managers +
        company.aiEmployees.executives;
    const dampedTotalAICount =
        dampedAICounts.workers + dampedAICounts.assistants + dampedAICounts.managers + dampedAICounts.executives;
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

    normalizeCompanyMoneyFields(company, state.macro);
}

function applyEarlyGameLayoffCap(
    company: Company,
    state: GameState,
    requestedHumanChange: number,
    stressLevel: CashStressLevel = 'none'
): number {
    if (requestedHumanChange >= 0) return requestedHumanChange;
    if (!company.aiCompanyPreset) return requestedHumanChange;
    // Cash-stressed preset companies must be able to shrink into their actual revenue base.
    if (isStressRelaxed(stressLevel)) return requestedHumanChange;

    const yearsSinceStart =
        (state.currentDate.getTime() - state.config.startDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
    if (yearsSinceStart >= EARLY_GAME_LAYOFF_YEARS) return requestedHumanChange;

    const maxEarlyLayoff = Math.max(1, Math.floor(company.humanEmployees * EARLY_GAME_LAYOFF_WEEKLY_CAP));
    return Math.max(-maxEarlyLayoff, requestedHumanChange);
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
    let totalCostNominal =
        (changes.workers > 0 ? (changes.workers * getAIMonthlyCost('worker', gameYear)) / 4 : 0) +
        (changes.assistants > 0 ? (changes.assistants * getAIMonthlyCost('assistant', gameYear)) / 4 : 0) +
        (changes.managers > 0 ? (changes.managers * getAIMonthlyCost('manager', gameYear)) / 4 : 0) +
        (changes.executives > 0 ? (changes.executives * getAIMonthlyCost('executive', gameYear)) / 4 : 0);

    const totalCostNumeraire = applyBitcoinStandardToNominalAmount(macro, totalCostNominal);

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
