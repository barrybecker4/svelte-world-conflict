import type { AiDifficulty, Industry } from '$lib/game/types';
import { CorporateCalculator } from '$lib/game/company/CorporateCalculator';
import { getEffectiveHumanSalary } from '$lib/game/company/formulas';
import {
    INDUSTRY_BUDGET_PREFERENCES,
    getMinAdvisable,
    type BudgetGuidance
} from '$lib/game/constants/industryBudgetPreferences';
import { getWeeklyFinancials, isInHiringDistress } from '../workforce/financials';
import type { AIDecisionContext } from '../shared/context';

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

/** Tilt RD/marketing when behind on net worth (multiplayer) or slightly ease when leading with cash. */
function applyNetWorthTilt(context: AIDecisionContext, base: number, kind: 'rd' | 'marketing'): number {
    const { netWorthRank, activeCompanyCount, leaderNetWorth, netWorthGapToLeader, difficulty } = context;
    if (activeCompanyCount <= 1) return base;

    const gapRatio = leaderNetWorth > 0 ? netWorthGapToLeader / leaderNetWorth : 0;

    if (netWorthRank > 1) {
        if (kind === 'rd') {
            const push = Math.min(8, 3 + gapRatio * 12);
            if (difficulty === 'easy') return base + push * 0.5;
            if (difficulty === 'medium') return base + push * 0.75;
            return base + push;
        }
        const push = Math.min(5, 2 + gapRatio * 8);
        if (difficulty === 'easy') return base + push * 0.5;
        if (difficulty === 'medium') return base + push * 0.75;
        return base + push;
    }

    if (netWorthRank === 1 && calculateCashRatio(context.company) > 0.25) {
        const pullRd = Math.min(4, 2 + gapRatio * 2);
        const pullMkt = Math.min(3, 1.5);
        if (kind === 'rd') {
            const pull = difficulty === 'hard' ? pullRd * 0.5 : pullRd;
            return base - pull;
        }
        const pull = difficulty === 'hard' ? pullMkt * 0.5 : pullMkt;
        return base - pull;
    }

    return base;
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
        hard: 1.2
    });

    const scaled = baseResearchAndDevelopment * difficultyMultiplier;
    return clampPercent(applyNetWorthTilt(context, scaled, 'rd'));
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

    if (calculateCashRatio(company) < 0.1) {
        baseMarketing -= 10;
    }

    const difficultyMultiplier = getDifficultyMultiplier(difficulty, {
        easy: 0.9,
        medium: 1.0,
        hard: 1.1
    });

    const scaled = baseMarketing * difficultyMultiplier;
    return clampPercent(applyNetWorthTilt(context, scaled, 'marketing'));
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

export function getAiPayrollTargetPercent(
    difficulty: AiDifficulty,
    gameYear: number,
    isAiCostEffective: boolean
): number {
    if (difficulty === 'easy') {
        if (gameYear < 2027) return 0;
        if (!isAiCostEffective) return 0;
        return 5;
    }

    if (difficulty === 'medium') {
        if (!isAiCostEffective) return 0;
        if (gameYear < 2027) return 5;
        if (gameYear < 2032) return 10 + (Math.max(0, gameYear - 2028) / 4) * 15;
        if (gameYear < 2040) return 25 + ((gameYear - 2032) / 8) * 15;
        return 40;
    }

    if (gameYear < 2024) return 0;
    if (gameYear < 2027) return 10 + ((gameYear - 2024) / 3) * 10;
    if (gameYear < 2030) return 25 + ((gameYear - 2027) / 3) * 20;
    if (gameYear < 2035) return 50 + ((gameYear - 2030) / 5) * 25;
    if (gameYear < 2045) return 79 + ((gameYear - 2035) / 10) * 20;
    return 99;
}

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
