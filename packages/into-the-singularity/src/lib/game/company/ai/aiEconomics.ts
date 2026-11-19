import type { AIEmployeeCounts, Company, MacroState } from '#lib/game/types.js';
import { getAIMonthlyCost } from '#lib/game/constants/index.js';
import { applyBitcoinStandardAmount, getSimulatedGameYear } from '#lib/game/company/monetary/monetaryStandard.js';
import { hasEffectiveMilestone } from '#lib/game/company/tech/techAdvantage.js';

function getTimeBasedEffectiveness(gameYear: number): number {
    if (gameYear < 2027) {
        return 0.7 + ((gameYear - 2024) / 3) * 0.2;
    }

    if (gameYear < 2030) {
        return 0.9 + ((gameYear - 2027) / 3) * 0.2;
    }

    return 1;
}

function getCompanyMilestoneBonus(company: Company): number {
    let bonus = 0;

    if (hasEffectiveMilestone(company, 'ai_workers_viable')) {
        bonus += 0.1;
    }

    if (hasEffectiveMilestone(company, 'multimodal_agents')) {
        bonus += 0.15;
    }

    if (hasEffectiveMilestone(company, 'proto_agi')) {
        bonus += 0.2;
    }

    if (hasEffectiveMilestone(company, 'agi')) {
        bonus += 0.3;
    }

    return bonus;
}

function getGlobalMilestoneBonus(macro: MacroState): number {
    let bonus = 0;

    if (macro.achievedMilestones.includes('ai_workers_viable')) {
        bonus += 0.05;
    }

    if (macro.achievedMilestones.includes('agi')) {
        bonus += 0.1;
    }

    return bonus;
}

function getAICostsForTier(
    tier: 'assistant' | 'worker' | 'manager' | 'executive',
    employeeCount: number,
    gameYear: number
): number {
    if (employeeCount <= 0) {
        return 0;
    }

    return employeeCount * getAIMonthlyCost(tier, gameYear);
}

export function calculateAICosts(
    aiEmployees: AIEmployeeCounts,
    macro: MacroState,
    gameYear = getSimulatedGameYear(macro)
): number {
    return (
        getAICostsForTier('assistant', aiEmployees.assistants, gameYear) +
        getAICostsForTier('worker', aiEmployees.workers, gameYear) +
        getAICostsForTier('manager', aiEmployees.managers, gameYear) +
        getAICostsForTier('executive', aiEmployees.executives, gameYear)
    );
}

export function calculateAIProductivityMultiplier(
    company: Company,
    macro: MacroState,
    gameYear = getSimulatedGameYear(macro)
): number {
    const yearsSince2024 = Math.max(0, gameYear - 2024);
    const baseMultiplier = 1 + yearsSince2024 * 0.02;
    const techBonus = getCompanyMilestoneBonus(company) + getGlobalMilestoneBonus(macro);
    const finalMultiplier = (baseMultiplier + techBonus) * getTimeBasedEffectiveness(gameYear);
    return Math.max(0.5, Math.min(3.5, finalMultiplier));
}

export function calculateEffectiveAICostPerHumanEquivalent(
    company: Company,
    macro: MacroState,
    gameYear = getSimulatedGameYear(macro)
): number {
    const productivityMultiplier = calculateAIProductivityMultiplier(company, macro, gameYear);
    let baseAICost = getAIMonthlyCost('worker', gameYear);

    if (macro.monetaryStandard === 'bitcoin') {
        baseAICost = applyBitcoinStandardAmount(baseAICost, macro);
    }

    return baseAICost / productivityMultiplier;
}
