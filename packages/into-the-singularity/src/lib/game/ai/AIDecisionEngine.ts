// AI Decision Engine - Makes decisions for AI players

import type { GameState, Company, WeeklyBudget } from '../types';
import {
    type AIDecisionContext,
    type AIDifficulty,
    decideRDPercent,
    decideMarketingPercent,
    decideEngineeringPercent,
    decideManufacturingPercent,
    decideAiPayrollPercent,
    decideHiringPlan,
    decideInvestments,
    decideLoanRequest,
    decideLoanRepayment,
    decideStockBuyback
} from './AiDecisionHeuristics';
import { INDUSTRY_MILESTONE_ORDER } from './aiConstants';

export type { AIDifficulty } from './AiDecisionHeuristics';

/**
 * Scale four budget percentages to sum to at most 100. Reserve is always derived as leftover.
 */
function scaleBudgetPercentages(budget: WeeklyBudget): void {
    const sumFour =
        budget.rdPercent +
        budget.marketingPercent +
        budget.engineeringPercent +
        budget.manufacturingPercent;
    if (sumFour > 100) {
        const scale = 100 / sumFour;
        budget.rdPercent *= scale;
        budget.marketingPercent *= scale;
        budget.engineeringPercent *= scale;
        budget.manufacturingPercent *= scale;
    }
}

/**
 * Generate weekly budget decisions for an AI player
 */
export function generateAIBudget(company: Company, state: GameState, difficulty: AIDifficulty): WeeklyBudget {
    const context: AIDecisionContext = {
        company,
        macro: state.macro,
        otherCompanies: Array.from(state.companies.values()).filter(c => c.id !== company.id),
        gameYear: state.currentDate.getFullYear(),
        difficulty,
        currentDate: state.currentDate
    };

    const budget: WeeklyBudget = {
        rdPercent: decideRDPercent(context),
        marketingPercent: decideMarketingPercent(context),
        engineeringPercent: decideEngineeringPercent(context),
        manufacturingPercent: decideManufacturingPercent(context),
        aiPayrollPercent: decideAiPayrollPercent(context),
        hiringPlan: decideHiringPlan(context),
        investmentOrders: decideInvestments(context),
        loanRequest: decideLoanRequest(context),
        loanRepayment: decideLoanRepayment(context),
        stockBuybackAmount: decideStockBuyback(context)
    };

    scaleBudgetPercentages(budget);
    return budget;
}

/**
 * Next R&D milestone for the company's industry, or 'agi' if industry done, or null if all done.
 */
export function decideRDFocus(company: Company, macro: GameState['macro']): string | null {
    const industryTech = INDUSTRY_MILESTONE_ORDER[company.industry] ?? [];

    for (const milestone of industryTech) {
        if (
            !company.techState.unlockedMilestones.includes(milestone) &&
            !macro.achievedMilestones.includes(milestone)
        ) {
            return milestone;
        }
    }

    if (!macro.achievedMilestones.includes('agi')) {
        return 'agi';
    }

    return null;
}
