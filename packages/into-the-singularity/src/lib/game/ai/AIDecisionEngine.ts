import type { Company, GameState, WeeklyBudget } from '../types';
import { createEmptyHiringPlan } from '../types';
import type { AIDifficulty } from './aiHeuristicsApi';
import {
    buildAIDecisionContext,
    isBitcoinTreasuryCompany,
    isHardMaximalist
} from './shared/context';
import {
    decideAiPayrollPercent,
    decideEngineeringPercent,
    decideManufacturingPercent,
    decideMarketingPercent,
    decideRDPercent
} from './budget/percentages';
import { decideInvestments } from './budget/investments';
import { decideStockBuyback } from './budget/financing';
import { decideRDFocus } from './research/focus';
import {
    enforceHardMaximalistMarketingFloor,
    rebalanceHardMaximalistReserveToEngMfg,
    scaleDiscretionaryIfOver100HoldMarketing
} from './budget/hardMaximalistDiscretionary';
import { TREASURY_MIN_MARKETING_PERCENT, TREASURY_MIN_RD_PERCENT } from '$lib/game/constants/bitcoinTreasuryConstants';

export type { AIDifficulty } from './aiHeuristicsApi';

/**
 * Scale four budget percentages to sum to at most 100. Reserve is always derived as leftover.
 */
function scaleBudgetPercentages(budget: WeeklyBudget): void {
    const sumFour =
        budget.rdPercent + budget.marketingPercent + budget.engineeringPercent + budget.manufacturingPercent;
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
        stockBuybackAmount: decideStockBuyback(context)
    };

    scaleBudgetPercentages(budget);
    const treasuryOperatingDiscipline = isHardMaximalist(context) || isBitcoinTreasuryCompany(context);
    if (treasuryOperatingDiscipline) {
        rebalanceHardMaximalistReserveToEngMfg(budget, company.industry);
    }
    if (treasuryOperatingDiscipline) {
        enforceHardMaximalistMarketingFloor(budget, company.industry);
        scaleDiscretionaryIfOver100HoldMarketing(budget, company.industry);
    }
    if (isBitcoinTreasuryCompany(context)) {
        budget.rdPercent = Math.max(budget.rdPercent, TREASURY_MIN_RD_PERCENT);
        budget.marketingPercent = Math.max(budget.marketingPercent, TREASURY_MIN_MARKETING_PERCENT);
        scaleBudgetPercentages(budget);
        if (treasuryOperatingDiscipline) {
            enforceHardMaximalistMarketingFloor(budget, company.industry);
            scaleDiscretionaryIfOver100HoldMarketing(budget, company.industry);
        }
    }
    return budget;
}

export { decideRDFocus } from './research/focus';
