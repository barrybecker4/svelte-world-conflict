// AI hiring plan logic - testable helpers for decideHiringPlan

import type { Company, WeeklyBudget } from '../types';
import { AI_TIERS, getAIMonthlyCost } from '../constants';
import { DAYS_PER_WEEK } from '../constants/gameConstants';

const WEEKS_PER_MONTH = 4;

export interface WeeklyFinancials {
    weeklyRevenue: number;
    weeklyCosts: number;
    availableCash: number;
}

export function getWeeklyFinancials(company: Company): WeeklyFinancials {
    return {
        weeklyRevenue: company.dailyRevenue * DAYS_PER_WEEK,
        weeklyCosts: company.dailyCosts.total * DAYS_PER_WEEK,
        availableCash: company.cash
    };
}

/** True if company should consider layoffs instead of hiring */
export function isInHiringDistress(financials: WeeklyFinancials, company: Company): boolean {
    return (
        financials.weeklyCosts > financials.weeklyRevenue * 1.1 &&
        financials.availableCash < company.valuation * 0.1
    );
}

export function buildDistressLayoffPlan(company: Company): WeeklyBudget['hiringPlan'] {
    const plan: WeeklyBudget['hiringPlan'] = {
        humans: 0,
        aiAssistants: 0,
        aiWorkers: 0,
        aiManagers: 0,
        aiExecutives: 0
    };
    if (company.humanEmployees > 10) {
        plan.humans = -Math.floor(company.humanEmployees * 0.05);
    }
    if (company.aiEmployees.assistants > 20) {
        plan.aiAssistants = -Math.floor(company.aiEmployees.assistants * 0.1);
    }
    if (company.aiEmployees.workers > 10) {
        plan.aiWorkers = -Math.floor(company.aiEmployees.workers * 0.08);
    }
    return plan;
}

export function emptyHiringPlan(): WeeklyBudget['hiringPlan'] {
    return {
        humans: 0,
        aiAssistants: 0,
        aiWorkers: 0,
        aiManagers: 0,
        aiExecutives: 0
    };
}

/** Weekly cost for one unit of an AI tier (monthly cost / 4) */
function weeklyCostForTier(tier: keyof typeof AI_TIERS, gameYear: number): number {
    return getAIMonthlyCost(tier, gameYear) / WEEKS_PER_MONTH;
}

export function addAssistantHiring(plan: WeeklyBudget['hiringPlan'], gameYear: number, company: Company): void {
    if (gameYear < AI_TIERS.assistant.availableFrom) return;
    const cost = weeklyCostForTier('assistant', gameYear);
    if (company.cash > cost * 20) {
        plan.aiAssistants = Math.floor(company.cash / cost / 20);
    }
}

export function addWorkerHiring(plan: WeeklyBudget['hiringPlan'], gameYear: number, company: Company): void {
    if (gameYear < AI_TIERS.worker.availableFrom) return;
    if (company.aiEmployees.assistants <= 50) return;
    const cost = weeklyCostForTier('worker', gameYear);
    if (company.cash > cost * 20) {
        plan.aiWorkers = Math.floor(company.cash / cost / 20);
    }
}

export function addManagerHiring(plan: WeeklyBudget['hiringPlan'], gameYear: number, company: Company): void {
    if (gameYear < AI_TIERS.manager.availableFrom) return;
    if (company.aiEmployees.workers <= 20) return;
    const cost = weeklyCostForTier('manager', gameYear);
    if (company.cash > cost * 20) {
        plan.aiManagers = Math.floor(company.cash / cost / 30);
    }
}

export function addExecutiveHiring(plan: WeeklyBudget['hiringPlan'], gameYear: number, company: Company): void {
    if (gameYear < AI_TIERS.executive.availableFrom) return;
    if (company.aiEmployees.managers <= 5) return;
    const cost = weeklyCostForTier('executive', gameYear);
    if (company.cash > cost * 20) {
        plan.aiExecutives = Math.floor(company.cash / cost / 50);
    }
}

export function addHumanHiring(plan: WeeklyBudget['hiringPlan'], financials: WeeklyFinancials, company: Company): void {
    if (financials.weeklyRevenue <= financials.weeklyCosts * 1.2) return;
    if (company.humanEmployees >= 1000) return;
    const canAfford = Math.floor(company.cash / 2000);
    plan.humans = Math.min(10, canAfford);
}

export function applyHiringPlanMultiplier(plan: WeeklyBudget['hiringPlan'], multiplier: number): void {
    plan.humans = Math.floor(plan.humans * multiplier);
    plan.aiAssistants = Math.floor(plan.aiAssistants * multiplier);
    plan.aiWorkers = Math.floor(plan.aiWorkers * multiplier);
    plan.aiManagers = Math.floor(plan.aiManagers * multiplier);
    plan.aiExecutives = Math.floor(plan.aiExecutives * multiplier);
}
