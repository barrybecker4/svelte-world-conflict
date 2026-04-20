import type { AiDifficulty, Industry } from '$lib/game/types';
import { CorporateCalculator } from '$lib/game/company/CorporateCalculator';
import { getEffectiveHumanSalary } from '$lib/game/company/formulas';
import {
    INDUSTRY_BUDGET_PREFERENCES,
    getMinAdvisable,
    type BudgetGuidance
} from '$lib/game/constants/industryBudgetPreferences';
import { getWeeklyFinancials, isInHiringDistress } from '../workforce/financials';
import { isHardMaximalist, type AIDecisionContext } from '../shared/context';
import { applyNetWorthTilt } from './percentages/netWorthTilt';
import { getAiPayrollTargetPercent } from './percentages/aiPayrollSchedule';

function getBaseResearchAndDevelopmentByIndustry(industry: Industry): number {
    if (['ai_ml', 'biotech', 'semiconductors'].includes(industry)) return 35;
    if (['robotics', 'energy'].includes(industry)) return 30;
    return 20;
}

function clampPercent(value: number): number {
    return Math.max(0, Math.min(100, value));
}

export function calculateCashRatio(company: AIDecisionContext['company']): number {
    if (company.valuation === 0) return 0;
    return company.cash / company.valuation;
}

export function getDifficultyMultiplier(difficulty: AiDifficulty, multipliers: Record<AiDifficulty, number>): number {
    return multipliers[difficulty];
}

export function decideRDPercent(context: AIDecisionContext): number {
    const { company, macro, difficulty } = context;
    let baseResearchAndDevelopment = getBaseResearchAndDevelopmentByIndustry(company.industry);

    if (company.techState.unlockedMilestones.length < macro.achievedMilestones.length * 0.5) {
        baseResearchAndDevelopment += 15;
    }

    const cashRatio = calculateCashRatio(company);
    if (cashRatio > 0.3) baseResearchAndDevelopment += 10;
    if (cashRatio < 0.1) baseResearchAndDevelopment -= 15;

    const difficultyMultiplier = getDifficultyMultiplier(difficulty, {
        easy: 0.8,
        medium: 1.0,
        hard: 1.28
    });

    let rd = baseResearchAndDevelopment * difficultyMultiplier;
    if (context.stance === 'rd_racer') {
        rd += 12;
    }
    rd = applyNetWorthTilt(context, rd, 'rd', cashRatio);
    if (isHardMaximalist(context)) {
        const rdMin = INDUSTRY_BUDGET_PREFERENCES[company.industry].rdMin ?? 10;
        rd = Math.max(rdMin, rd * 0.76);
    }
    return clampPercent(rd);
}

export function decideMarketingPercent(context: AIDecisionContext): number {
    const { company, difficulty } = context;
    let baseMarketing = 15;

    if (['consumer_tech', 'finance'].includes(company.industry)) {
        baseMarketing = 25;
    }

    if (company.brandStrength < 50) {
        baseMarketing += 10;
    }

    const marketingCashRatio = calculateCashRatio(company);
    if (marketingCashRatio < 0.1) {
        baseMarketing -= 10;
    }

    const difficultyMultiplier = getDifficultyMultiplier(difficulty, {
        easy: 0.9,
        medium: 1.0,
        hard: 1.16
    });

    const scaled = baseMarketing * difficultyMultiplier;
    return clampPercent(applyNetWorthTilt(context, scaled, 'marketing', marketingCashRatio));
}

function getGuidanceTargetPercent(
    guidance: BudgetGuidance | undefined,
    cashRatio: number,
    difficulty: AiDifficulty
): number {
    const minimumAdvisable = getMinAdvisable(guidance, 5);
    if (cashRatio < 0.1) return minimumAdvisable;

    const optimal = guidance?.[2] ?? 15;
    const difficultyTarget = getDifficultyMultiplier(difficulty, {
        easy: 0,
        medium: 0.5,
        hard: 1.0
    });
    const target = minimumAdvisable + (optimal - minimumAdvisable) * difficultyTarget;

    return Math.max(minimumAdvisable, Math.min(optimal, Math.round(target)));
}

export function decideEngineeringPercent(context: AIDecisionContext): number {
    const preferences = INDUSTRY_BUDGET_PREFERENCES[context.company.industry];
    return getGuidanceTargetPercent(
        preferences.engineeringGuidance,
        calculateCashRatio(context.company),
        context.difficulty
    );
}

export function decideManufacturingPercent(context: AIDecisionContext): number {
    const preferences = INDUSTRY_BUDGET_PREFERENCES[context.company.industry];
    return getGuidanceTargetPercent(
        preferences.manufacturingGuidance,
        calculateCashRatio(context.company),
        context.difficulty
    );
}

export { getAiPayrollTargetPercent };

export function decideAiPayrollPercent(context: AIDecisionContext): number {
    const { company, macro, difficulty, gameYear } = context;
    const cashRatio = calculateCashRatio(company);
    const financials = getWeeklyFinancials(company);
    if (cashRatio < 0.15) return 0;
    if (isInHiringDistress(financials, company)) return 0;

    const annualAiCostPerHumanEquivalent =
        CorporateCalculator.calculateEffectiveAICostPerHumanEquivalent(company, macro, gameYear) * 12;
    const annualHumanSalary = getEffectiveHumanSalary(company, macro);
    const isAiCostEffective = annualAiCostPerHumanEquivalent < annualHumanSalary * 1.2;

    return getAiPayrollTargetPercent(difficulty, gameYear, isAiCostEffective);
}
