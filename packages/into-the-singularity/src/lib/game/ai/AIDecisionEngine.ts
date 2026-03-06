import type { Company, GameState, WeeklyBudget } from '../types';
import { createEmptyHiringPlan } from '../types';
import type { AIDifficulty } from './AiDecisionHeuristics';
import { buildAIDecisionContext } from './shared/context';
import {
    decideAiPayrollPercent,
    decideEngineeringPercent,
    decideManufacturingPercent,
    decideMarketingPercent,
    decideRDPercent
} from './budget/percentages';
import { decideInvestments } from './budget/investments';
import { decideLoanRepayment, decideLoanRequest, decideStockBuyback } from './budget/financing';
import { decideRDFocus } from './research/focus';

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
    const context = buildAIDecisionContext(company, state, difficulty);

    const budget: WeeklyBudget = {
        rdPercent: decideRDPercent(context),
        marketingPercent: decideMarketingPercent(context),
        engineeringPercent: decideEngineeringPercent(context),
        manufacturingPercent: decideManufacturingPercent(context),
        aiPayrollPercent: decideAiPayrollPercent(context),
        hiringPlan: createEmptyHiringPlan(),
        investmentOrders: decideInvestments(context),
        loanRequest: decideLoanRequest(context),
        loanRepayment: decideLoanRepayment(context),
        stockBuybackAmount: decideStockBuyback(context)
    };

    scaleBudgetPercentages(budget);
    return budget;
}

export { decideRDFocus } from './research/focus';
