// AI Decision Engine - Makes decisions for AI players

import type { GameState, Company, WeeklyBudget } from '../types';
import {
    type AIDecisionContext,
    type AIDifficulty,
    decideRDPercent,
    decideMarketingPercent,
    decideLobbyingPercent,
    decideEngineeringPercent,
    decideManufacturingPercent,
    decideAiPayrollPercent,
    decideHiringPlan,
    decideInvestments,
    decideLoanRequest,
    decideLoanRepayment
} from './AiDecisionHeuristics';
import { INDUSTRY_MILESTONE_ORDER } from './aiConstants';

export type { AIDifficulty } from './AiDecisionHeuristics';

/**
 * Scale five budget percentages to sum to 100 and set reserve to the remainder.
 */
function scaleBudgetPercentagesAndReserve(budget: WeeklyBudget): void {
    const sumFive =
        budget.rdPercent +
        budget.marketingPercent +
        budget.lobbyingPercent +
        budget.engineeringPercent +
        budget.manufacturingPercent;
    if (sumFive > 100) {
        const scale = 100 / sumFive;
        budget.rdPercent *= scale;
        budget.marketingPercent *= scale;
        budget.lobbyingPercent *= scale;
        budget.engineeringPercent *= scale;
        budget.manufacturingPercent *= scale;
    }
    budget.reservePercent = Math.max(
        0,
        100 -
            budget.rdPercent -
            budget.marketingPercent -
            budget.lobbyingPercent -
            budget.engineeringPercent -
            budget.manufacturingPercent
    );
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
        difficulty
    };

    const budget: WeeklyBudget = {
        rdPercent: decideRDPercent(context),
        marketingPercent: decideMarketingPercent(context),
        lobbyingPercent: decideLobbyingPercent(context),
        engineeringPercent: decideEngineeringPercent(context),
        manufacturingPercent: decideManufacturingPercent(context),
        reservePercent: 0,
        aiPayrollPercent: decideAiPayrollPercent(context),
        hiringPlan: decideHiringPlan(context),
        investmentOrders: decideInvestments(context),
        loanRequest: decideLoanRequest(context),
        loanRepayment: decideLoanRepayment(context)
    };

    scaleBudgetPercentagesAndReserve(budget);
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
